package com.aeroobd.cockpit;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.view.WindowManager;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.locks.LockSupport;

@CapacitorPlugin(
    name = "ObdBluetooth",
    permissions = {
        @Permission(
            alias = "bluetooth",
            strings = {
                Manifest.permission.BLUETOOTH,
                Manifest.permission.BLUETOOTH_ADMIN,
                Manifest.permission.ACCESS_FINE_LOCATION
            }
        ),
        @Permission(
            alias = "bluetoothModern",
            strings = {
                Manifest.permission.BLUETOOTH_CONNECT,
                Manifest.permission.BLUETOOTH_SCAN,
                Manifest.permission.ACCESS_FINE_LOCATION
            }
        )
    }
)
public class ObdBluetoothPlugin extends Plugin {
    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private BluetoothSocket socket;
    private InputStream inputStream;
    private OutputStream outputStream;

    private BluetoothAdapter getAdapter() {
        BluetoothManager manager = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        return manager != null ? manager.getAdapter() : BluetoothAdapter.getDefaultAdapter();
    }

    @PluginMethod
    public void requestPermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (getPermissionState("bluetoothModern") == PermissionState.GRANTED) {
                JSObject ret = new JSObject();
                ret.put("granted", true);
                call.resolve(ret);
                return;
            }
            requestPermissionForAlias("bluetoothModern", call, "permissionsCallback");
        } else {
            if (getPermissionState("bluetooth") == PermissionState.GRANTED) {
                JSObject ret = new JSObject();
                ret.put("granted", true);
                call.resolve(ret);
                return;
            }
            requestPermissionForAlias("bluetooth", call, "permissionsCallback");
        }
    }

    @PermissionCallback
    private void permissionsCallback(PluginCall call) {
        boolean granted = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            ? getPermissionState("bluetoothModern") == PermissionState.GRANTED
            : getPermissionState("bluetooth") == PermissionState.GRANTED;
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void getPairedDevices(PluginCall call) {
        BluetoothAdapter adapter = getAdapter();
        if (adapter == null) {
            call.reject("Bluetooth not supported on this device.");
            return;
        }
        if (!adapter.isEnabled()) {
            call.reject("Please enable Bluetooth in Android settings.");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
            ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
            call.reject("BLUETOOTH_CONNECT permission not granted.");
            return;
        }

        JSArray list = new JSArray();
        Set<BluetoothDevice> bonded = adapter.getBondedDevices();
        if (bonded != null) {
            for (BluetoothDevice device : bonded) {
                JSObject obj = new JSObject();
                obj.put("name", device.getName() != null ? device.getName() : "OBD Device");
                obj.put("address", device.getAddress());
                obj.put("bonded", true);
                list.put(obj);
            }
        }
        JSObject ret = new JSObject();
        ret.put("devices", list);
        call.resolve(ret);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void connect(PluginCall call) {
        String address = call.getString("address");
        if (address == null || !BluetoothAdapter.checkBluetoothAddress(address)) {
            call.reject("Valid Bluetooth MAC address is required.");
            return;
        }

        executor.execute(() -> {
            try {
                closeSocketQuietly();
                BluetoothAdapter adapter = getAdapter();
                if (adapter == null) {
                    call.reject("Bluetooth adapter unavailable.");
                    return;
                }
                adapter.cancelDiscovery();
                BluetoothDevice device = adapter.getRemoteDevice(address);
                BluetoothSocket tmpSocket;
                try {
                    tmpSocket = device.createRfcommSocketToServiceRecord(SPP_UUID);
                    tmpSocket.connect();
                } catch (IOException primaryEx) {
                    tmpSocket = device.createInsecureRfcommSocketToServiceRecord(SPP_UUID);
                    tmpSocket.connect();
                }

                socket = tmpSocket;
                inputStream = socket.getInputStream();
                outputStream = socket.getOutputStream();

                JSObject ret = new JSObject();
                ret.put("connected", true);
                ret.put("name", device.getName());
                call.resolve(ret);
            } catch (Exception e) {
                closeSocketQuietly();
                call.reject("Failed to connect to OBD-II adapter: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        executor.execute(() -> {
            closeSocketQuietly();
            call.resolve();
        });
    }

    @PluginMethod
    public void sendCommand(PluginCall call) {
        String rawCommand = call.getString("command");
        if (rawCommand == null || rawCommand.trim().isEmpty()) {
            call.reject("Command is required.");
            return;
        }
        // Sanitize: strip control characters to prevent command injection
        String sanitized = rawCommand.replaceAll("[\\r\\n\\x00-\\x1F\\x7F]", "").trim();
        if (sanitized.isEmpty() || sanitized.length() > 32) {
            call.reject("Invalid OBD command.");
            return;
        }

        executor.execute(() -> {
            if (socket == null || !socket.isConnected() || outputStream == null || inputStream == null) {
                call.reject("Not connected to OBD-II adapter.");
                return;
            }
            try {
                // Drain stale bytes cleanly
                byte[] drainBuf = new byte[256];
                while (inputStream.available() > 0) {
                    inputStream.read(drainBuf, 0, Math.min(drainBuf.length, inputStream.available()));
                }

                String payload = sanitized + "\r";
                outputStream.write(payload.getBytes(StandardCharsets.US_ASCII));
                outputStream.flush();

                StringBuilder sb = new StringBuilder(64);
                byte[] readBuf = new byte[256];
                long deadline = System.currentTimeMillis() + 1800;
                boolean done = false;

                while (!done && System.currentTimeMillis() < deadline && sb.length() < 4096) {
                    int avail = inputStream.available();
                    if (avail > 0) {
                        int count = inputStream.read(readBuf, 0, Math.min(readBuf.length, avail));
                        if (count == -1) break;
                        for (int i = 0; i < count; i++) {
                            char c = (char) (readBuf[i] & 0xFF);
                            if (c == '>') {
                                done = true;
                                break;
                            }
                            sb.append(c);
                        }
                    } else {
                        // 0.25ms ultra-low-latency spin wait
                        LockSupport.parkNanos(250_000L);
                    }
                }
                JSObject ret = new JSObject();
                ret.put("response", sb.toString());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("OBD I/O error: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void startForegroundService(PluginCall call) {
        Intent intent = new Intent(getContext(), ObdForegroundService.class);
        intent.putExtra("title", call.getString("title", "AeroOBD Cockpit Active"));
        intent.putExtra("body", call.getString("body", "Logging OBD-II telemetry & GPS route"));
        ContextCompat.startForegroundService(getContext(), intent);
        call.resolve();
    }

    @PluginMethod
    public void stopForegroundService(PluginCall call) {
        Intent intent = new Intent(getContext(), ObdForegroundService.class);
        getContext().stopService(intent);
        call.resolve();
    }

    @PluginMethod
    public void setKeepScreenOn(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> {
                if (enabled) {
                    getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else {
                    getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }
        call.resolve();
    }

    private void closeSocketQuietly() {
        try {
            if (inputStream != null) inputStream.close();
        } catch (IOException ignored) {}
        try {
            if (outputStream != null) outputStream.close();
        } catch (IOException ignored) {}
        try {
            if (socket != null) socket.close();
        } catch (IOException ignored) {}
        inputStream = null;
        outputStream = null;
        socket = null;
    }
}
