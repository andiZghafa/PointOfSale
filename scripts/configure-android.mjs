import { readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import process from "node:process";
import { fileURLToPath } from "node:url";

const inputUrl = process.argv[2] || process.env.POS_ANDROID_URL;

if (!inputUrl) {
    console.error(
        "Masukkan URL POS. Contoh: npm run android:configure -- https://pos.domain.com"
    );
    process.exit(1);
}

let appUrl;
try {
    appUrl = new URL(inputUrl);
} catch {
    console.error("URL tidak valid. Gunakan URL lengkap, misalnya https://pos.domain.com");
    process.exit(1);
}

if (!["http:", "https:"].includes(appUrl.protocol)) {
    console.error("URL POS harus menggunakan http:// atau https://");
    process.exit(1);
}

if (appUrl.protocol !== "https:" && !["localhost", "127.0.0.1", "10.0.2.2"].includes(appUrl.hostname)) {
    console.warn("PERINGATAN: gunakan HTTPS untuk APK produksi.");
}

const configPath = new URL("../capacitor.config.json", import.meta.url);
const config = JSON.parse(await readFile(configPath, "utf8"));
config.server = {
    ...(config.server || {}),
    url: appUrl.toString().replace(/\/$/, ""),
    cleartext: appUrl.protocol === "http:",
};

await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
console.log(`URL APK disetel ke ${config.server.url}`);

const projectRoot = fileURLToPath(new URL("..", import.meta.url));
const capacitorCli = fileURLToPath(
    new URL("../node_modules/@capacitor/cli/bin/capacitor", import.meta.url)
);
execFileSync(process.execPath, [capacitorCli, "sync", "android"], {
    cwd: projectRoot,
    stdio: "inherit",
});
