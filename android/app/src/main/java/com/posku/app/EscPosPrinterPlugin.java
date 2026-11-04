package com.posku.app;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.OutputStream;
import java.net.SocketTimeoutException;
import java.nio.charset.Charset;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(
    name = "EscPosPrinter",
    permissions = {
        @Permission(
            alias = "bluetooth",
            strings = {
                Manifest.permission.BLUETOOTH_CONNECT,
                Manifest.permission.BLUETOOTH_SCAN
            }
        )
    }
)
public class EscPosPrinterPlugin extends Plugin {
    private static final String PREFS_NAME = "posku_printer";
    private static final String PREF_ADDRESS = "selected_address";
    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private final ExecutorService printQueue = Executors.newSingleThreadExecutor();
    private final ScheduledExecutorService connectionWatchdog = Executors.newSingleThreadScheduledExecutor();

    private BluetoothAdapter adapter() {
        return BluetoothAdapter.getDefaultAdapter();
    }

    private SharedPreferences preferences() {
        return getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private boolean isPaired(Set<BluetoothDevice> devices, String address) {
        if (address == null || address.isBlank()) {
            return false;
        }

        for (BluetoothDevice device : devices) {
            if (device.getAddress().equals(address)) {
                return true;
            }
        }

        return false;
    }

    private int printerNameScore(BluetoothDevice device) {
        String name = device.getName();
        if (name == null) {
            return 0;
        }

        String normalized = name.toUpperCase();
        if (normalized.contains("BP-LITE") || normalized.contains("LITE80")) {
            return 100;
        }
        if (normalized.contains("THERMAL") || normalized.contains("PRINTER")) {
            return 80;
        }
        if (normalized.contains("POS")) {
            return 60;
        }

        return 0;
    }

    private String selectedOrAutomaticAddress(BluetoothAdapter bluetoothAdapter, String requestedAddress) {
        Set<BluetoothDevice> devices = bluetoothAdapter.getBondedDevices();
        if (isPaired(devices, requestedAddress)) {
            return requestedAddress;
        }

        String savedAddress = preferences().getString(PREF_ADDRESS, null);
        if (isPaired(devices, savedAddress)) {
            return savedAddress;
        }

        BluetoothDevice bestMatch = null;
        int bestScore = 0;
        for (BluetoothDevice device : devices) {
            int score = printerNameScore(device);
            if (score > bestScore) {
                bestScore = score;
                bestMatch = device;
            }
        }

        if (bestMatch == null && devices.size() == 1) {
            bestMatch = devices.iterator().next();
        }

        if (bestMatch == null) {
            return null;
        }

        String address = bestMatch.getAddress();
        preferences().edit().putString(PREF_ADDRESS, address).apply();
        return address;
    }

    private BluetoothSocket connectWithTimeout(
        BluetoothDevice device,
        boolean insecure,
        int timeoutSeconds
    ) throws Exception {
        BluetoothSocket socket = insecure
            ? device.createInsecureRfcommSocketToServiceRecord(SPP_UUID)
            : device.createRfcommSocketToServiceRecord(SPP_UUID);
        AtomicBoolean connectionFinished = new AtomicBoolean(false);
        AtomicBoolean connectionTimedOut = new AtomicBoolean(false);
        ScheduledFuture<?> timeoutTask = connectionWatchdog.schedule(() -> {
            if (connectionFinished.compareAndSet(false, true)) {
                connectionTimedOut.set(true);
                try {
                    socket.close();
                } catch (Exception ignored) {
                    // Closing the socket interrupts a blocked connect call.
                }
            }
        }, timeoutSeconds, TimeUnit.SECONDS);

        try {
            socket.connect();
            if (connectionTimedOut.get()) {
                throw new SocketTimeoutException("Bluetooth connection timed out");
            }
            connectionFinished.set(true);
            return socket;
        } catch (Exception error) {
            try {
                socket.close();
            } catch (Exception ignored) {
                // Socket may already be closed by the timeout watchdog.
            }

            if (connectionTimedOut.get()) {
                throw new SocketTimeoutException("Bluetooth connection timed out");
            }
            throw error;
        } finally {
            connectionFinished.set(true);
            timeoutTask.cancel(false);
        }
    }

    private boolean needsRuntimePermission() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            && getPermissionState("bluetooth") != PermissionState.GRANTED;
    }

    private void withBluetoothPermission(PluginCall call, Runnable action) {
        if (needsRuntimePermission()) {
            requestPermissionForAlias("bluetooth", call, "bluetoothPermissionCallback");
            return;
        }
        action.run();
    }

    @PermissionCallback
    private void bluetoothPermissionCallback(PluginCall call) {
        if (getPermissionState("bluetooth") != PermissionState.GRANTED) {
            call.reject("Izin Bluetooth diperlukan untuk mencetak.");
            return;
        }

        String pendingAction = call.getString("_action", "list");
        if ("print".equals(pendingAction)) {
            performPrint(call);
        } else if ("select".equals(pendingAction)) {
            performSelect(call);
        } else {
            performList(call);
        }
    }

    @PluginMethod
    public void listPaired(PluginCall call) {
        call.getData().put("_action", "list");
        withBluetoothPermission(call, () -> performList(call));
    }

    private void performList(PluginCall call) {
        BluetoothAdapter bluetoothAdapter = adapter();
        if (bluetoothAdapter == null) {
            call.reject("Perangkat ini tidak mendukung Bluetooth.");
            return;
        }
        if (!bluetoothAdapter.isEnabled()) {
            call.reject("Bluetooth belum aktif.");
            return;
        }

        String selectedAddress = selectedOrAutomaticAddress(bluetoothAdapter, null);
        JSArray printers = new JSArray();
        Set<BluetoothDevice> devices = bluetoothAdapter.getBondedDevices();
        for (BluetoothDevice device : devices) {
            JSObject printer = new JSObject();
            printer.put("name", device.getName() == null ? "Bluetooth Printer" : device.getName());
            printer.put("address", device.getAddress());
            printer.put("selected", device.getAddress().equals(selectedAddress));
            printers.put(printer);
        }

        JSObject result = new JSObject();
        result.put("printers", printers);
        result.put("selectedAddress", selectedAddress);
        call.resolve(result);
    }

    @PluginMethod
    public void selectPrinter(PluginCall call) {
        call.getData().put("_action", "select");
        withBluetoothPermission(call, () -> performSelect(call));
    }

    private void performSelect(PluginCall call) {
        String address = call.getString("address");
        if (address == null || address.isBlank()) {
            call.reject("Pilih printer terlebih dahulu.");
            return;
        }

        BluetoothAdapter bluetoothAdapter = adapter();
        if (bluetoothAdapter == null || !bluetoothAdapter.isEnabled()) {
            call.reject("Bluetooth belum aktif.");
            return;
        }

        boolean paired = false;
        for (BluetoothDevice device : bluetoothAdapter.getBondedDevices()) {
            if (device.getAddress().equals(address)) {
                paired = true;
                break;
            }
        }
        if (!paired) {
            call.reject("Printer belum dipasangkan di pengaturan Bluetooth Android.");
            return;
        }

        preferences().edit().putString(PREF_ADDRESS, address).apply();
        JSObject result = new JSObject();
        result.put("selectedAddress", address);
        call.resolve(result);
    }

    @PluginMethod
    public void printText(PluginCall call) {
        call.getData().put("_action", "print");
        withBluetoothPermission(call, () -> performPrint(call));
    }

    private void performPrint(PluginCall call) {
        String text = call.getString("text");
        if (text == null || text.isBlank()) {
            call.reject("Isi cetak kosong.");
            return;
        }

        int copies = Math.max(1, Math.min(5, call.getInt("copies", 1)));
        boolean cut = call.getBoolean("cut", true);
        boolean compact = call.getBoolean("compact", false);
        double fontSize = Math.max(
            4.5,
            Math.min(10.0, call.getDouble("fontSize", compact ? 5.5 : 8.0))
        );

        printQueue.execute(() -> {
            BluetoothSocket socket = null;
            try {
                BluetoothAdapter bluetoothAdapter = adapter();
                if (bluetoothAdapter == null || !bluetoothAdapter.isEnabled()) {
                    throw new IllegalStateException("Bluetooth belum aktif.");
                }

                String address = selectedOrAutomaticAddress(
                    bluetoothAdapter,
                    call.getString("address")
                );
                if (address == null || address.isBlank()) {
                    throw new IllegalStateException(
                        "Printer belum dipilih. Pair BP-LITE80D atau pilih printer dari Pengaturan Printer."
                    );
                }

                BluetoothDevice device = bluetoothAdapter.getRemoteDevice(address);
                bluetoothAdapter.cancelDiscovery();
                try {
                    // Most low-cost ESC/POS printers expose an insecure SPP channel.
                    socket = connectWithTimeout(device, true, 8);
                } catch (Exception insecureError) {
                    // Some models only accept an authenticated RFCOMM channel.
                    socket = connectWithTimeout(device, false, 8);
                }

                OutputStream output = socket.getOutputStream();
                Charset charset = Charset.forName("CP437");
                for (int copy = 0; copy < copies; copy++) {
                    output.write(new byte[] { 0x1B, 0x40 }); // ESC @ initialize
                    if (fontSize <= 6.0) {
                        output.write(new byte[] { 0x1B, 0x4D, 0x01 }); // ESC M 1: Font B (small)
                        output.write(new byte[] { 0x0F }); // SI: condensed character mode
                        output.write(new byte[] { 0x1B, 0x33, 0x12 }); // ESC 3 18: compact line spacing
                    } else if (fontSize <= 7.5) {
                        output.write(new byte[] { 0x1B, 0x4D, 0x01 }); // ESC M 1: Font B (small)
                        output.write(new byte[] { 0x1B, 0x33, 0x16 }); // ESC 3 22: small line spacing
                    }
                    output.write(text.getBytes(charset));
                    output.write(new byte[] { 0x0A, 0x0A, 0x0A });
                    if (cut) {
                        output.write(new byte[] { 0x1D, 0x56, 0x42, 0x00 }); // GS V partial cut
                    }
                    output.flush();
                }

                JSObject result = new JSObject();
                result.put("printed", true);
                result.put("address", address);
                call.resolve(result);
            } catch (SecurityException error) {
                call.reject("Izin Bluetooth ditolak.", error);
            } catch (Exception error) {
                if (error instanceof SocketTimeoutException) {
                    call.reject(
                        "Printer tidak merespons. Pastikan printer menyala dan tidak dipakai tablet lain.",
                        error
                    );
                } else {
                    call.reject("Gagal terhubung atau mencetak: " + error.getMessage(), error);
                }
            } finally {
                if (socket != null) {
                    try {
                        socket.close();
                    } catch (Exception ignored) {
                        // Nothing else to clean up.
                    }
                }
            }
        });
    }

    @PluginMethod
    public void testPrint(PluginCall call) {
        JSObject data = call.getData();
        data.put("text", "IDM POINT OF SALE\n===============================\nPrinter Bluetooth terhubung.\nTes berhasil.\n===============================\n");
        data.put("cut", true);
        printText(call);
    }

    @Override
    protected void handleOnDestroy() {
        printQueue.shutdownNow();
        connectionWatchdog.shutdownNow();
        super.handleOnDestroy();
    }
}
