const { withAndroidManifest, withInfoPlist } = require("@expo/config-plugins");

const ANDROID_PERMISSIONS = [
  { name: "android.permission.BLUETOOTH", maxSdkVersion: "30" },
  { name: "android.permission.BLUETOOTH_ADMIN", maxSdkVersion: "30" },
  { name: "android.permission.ACCESS_FINE_LOCATION", maxSdkVersion: "30" },
  { name: "android.permission.BLUETOOTH_SCAN", minSdkVersion: "31", usesPermissionFlags: "neverForLocation" },
  { name: "android.permission.BLUETOOTH_CONNECT", minSdkVersion: "31" },
];

const DEFAULT_IOS_PROTOCOLS = [
  "com.epson.escp",
  "com.epson.escpos",
  "com.starmicronics.starprnt",
  "com.zebra.rawport",
];

function mergePermission(permissions, permission) {
  const attrs = { "android:name": permission.name };
  if (permission.maxSdkVersion) attrs["android:maxSdkVersion"] = permission.maxSdkVersion;
  if (permission.minSdkVersion) attrs["android:minSdkVersion"] = permission.minSdkVersion;
  if (permission.usesPermissionFlags) attrs["android:usesPermissionFlags"] = permission.usesPermissionFlags;

  const existing = permissions.find((item) => item.$?.["android:name"] === permission.name);
  if (existing) {
    existing.$ = { ...existing.$, ...attrs };
  } else {
    permissions.push({ $: attrs });
  }
}

function withBluetoothClassic(config, options = {}) {
  const iosProtocols = Array.isArray(options.iosProtocols) && options.iosProtocols.length > 0
    ? options.iosProtocols
    : DEFAULT_IOS_PROTOCOLS;

  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    manifest["uses-permission"] = manifest["uses-permission"] ?? [];
    for (const permission of ANDROID_PERMISSIONS) {
      mergePermission(manifest["uses-permission"], permission);
    }
    return mod;
  });

  config = withInfoPlist(config, (mod) => {
    const plist = mod.modResults;
    const bluetoothUsage = "AutoPOS memerlukan Bluetooth untuk menghubungkan dan mencetak nota ke printer thermal ESC/POS.";
    plist.NSBluetoothAlwaysUsageDescription = plist.NSBluetoothAlwaysUsageDescription ?? bluetoothUsage;
    plist.NSBluetoothPeripheralUsageDescription = plist.NSBluetoothPeripheralUsageDescription ?? bluetoothUsage;
    const existing = Array.isArray(plist.UISupportedExternalAccessoryProtocols)
      ? plist.UISupportedExternalAccessoryProtocols
      : [];
    plist.UISupportedExternalAccessoryProtocols = Array.from(new Set([...existing, ...iosProtocols]));
    return mod;
  });

  return config;
}

module.exports = withBluetoothClassic;
