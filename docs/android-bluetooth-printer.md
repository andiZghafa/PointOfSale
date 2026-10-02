# APK Android dan Printer Bluetooth

APK IDM POS menggunakan Capacitor dan bridge native Bluetooth Classic (SPP). Printer disambungkan langsung dari APK ke printer ESC/POS, tanpa RawBT atau aplikasi printer pihak ketiga.

## Persiapan komputer build

1. Install Android Studio versi terbaru beserta Android SDK 36.
2. Pastikan JDK 21 dari Android Studio tersedia.
3. Jalankan `npm install` dan `composer install`.
4. Domain POS produksi wajib sudah dapat diakses melalui HTTPS.

## Menentukan domain aplikasi

Jalankan dari root repository:

```bash
npm run android:configure -- https://pos.domain-anda.com
```

Perintah tersebut mengubah `server.url` pada `capacitor.config.json` dan menyinkronkannya ke proyek Android. Ulangi setiap kali domain aplikasi berubah.

Untuk emulator Android yang mengakses Laravel di komputer host, gunakan:

```bash
npm run android:configure -- http://10.0.2.2:8000
```

## Membuka dan membuat APK

```bash
npm run android:open
```

Di Android Studio, tunggu Gradle Sync selesai. Pilih **Build > Build APK(s)** untuk APK debug. APK berada di `android/app/build/outputs/apk/debug/app-debug.apk`.

APK produksi harus dibuat dengan signing key milik IDM melalui **Build > Generate Signed Bundle / APK**. Simpan keystore dan password di password manager; jangan commit ke repository.

## Menyambungkan BP-LITE80D

1. Nyalakan printer dan Bluetooth tablet.
2. Pair printer lewat **Settings > Bluetooth** Android. PIN umum printer thermal adalah `0000` atau `1234`; gunakan manual perangkat jika keduanya gagal.
3. Buka APK IDM POS dan login.
4. Buka **Pengaturan > Printer**.
5. Izinkan akses perangkat Bluetooth ketika diminta.
6. Tekan refresh, pilih BP-LITE80D, lalu tekan **Tes Cetak dan Cutter**.

Printer default disimpan lokal pada tablet, bukan di database server. Browser biasa tetap menggunakan dialog print bawaan. Dari APK, struk transaksi, struk dapur, dan open bill dicetak langsung tanpa preview.

## Batas proof-of-concept

- Integrasi memakai UUID Bluetooth Serial Port Profile standar dan perintah ESC/POS.
- Printer harus sudah dipasangkan dari Settings Android; APK tidak melakukan discovery perangkat liar.
- Cetak native saat ini berbasis teks. Logo bitmap dapat ditambahkan setelah tes koneksi, lebar kertas, encoding, dan cutter berhasil pada unit BP-LITE80D asli.
- Satu tablet sebaiknya memakai satu printer default. Untuk banyak tablet ke satu printer, gunakan printer LAN atau print gateway agar antrean tidak saling berebut.
