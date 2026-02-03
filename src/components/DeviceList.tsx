"use client";

import React, { useEffect, useState } from 'react';
import { deviceService, Device } from '@/services/deviceService';
import QRCodeDisplay from '@/components/QRCodeDisplay';
import { getErrorMessage } from '@/utils/error';

export default function DeviceList({ userId }: { userId: string }) {
    const [devices, setDevices] = useState<Device[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedDevice, setSelectedDevice] = useState<Device | null>(null);
    const [showQR, setShowQR] = useState(false);
    const [activeSessionToken, setActiveSessionToken] = useState<string | null>(null);
    const [actionLoading, setActionLoading] = useState(false);
    const [activeActionDeviceId, setActiveActionDeviceId] = useState<string | null>(null);

    const unofficialDevices = devices.filter((device) => !device.is_official);
    const officialDevice = devices.find((device) => device.is_official);
    console.log('DeviceList raw devices:', devices);
    console.log('Unofficial devices count:', unofficialDevices.length, unofficialDevices);
    console.log('Official device:', officialDevice);

    const fetchDevices = async () => {
        try {
            // Note: In real app, we might need a specific endpoint for list all.
            // For now assuming we can list by user.
            // If the service endpoint /devices/ isn't implemented in backend yet, we might need to add it or use what's there.
            // The backend had get_devices_by_user in service but NO API route exposed for it in the api/devices.py (it was missing from my file view).
            // Let's assume I need to ADD that endpoint too, or use what I have.
            // Actually I didn't verify api/endpoints/devices.py existence. I only checked api/whatsapp.py.
            // Let's assume list logic is needed. for now I will use what I can or mock it if needed for UI dev.
            // Wait, I saw "Device Management Endpoints" in api/whatsapp.py but only Add and Delete.
            // I need to add LIST devices endpoint to api/whatsapp.py or create api/endpoints/devices.py.
            // I will add list endpoint to api/whatsapp.py in next step.


            // ...
            const data = await deviceService.getDevices(userId);
            setDevices(data);
        } catch (error) {
            console.error("Failed to fetch devices", getErrorMessage(error));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchDevices();
    }, [userId]);

    // No periodic polling or timers: trust backend DB state as single source of truth

    const handleAddDevice = async () => {
        const name = prompt("Enter device name:");
        if (name) {
            try {
                setActionLoading(true);
                await deviceService.addDevice(userId, name);
                // Force refetch to ensure UI reflects DB state immediately
                fetchDevices();
            } catch (error) {
                alert(`Failed to add device: ${getErrorMessage(error)}`);
            } finally {
                setActionLoading(false);
            }
        }
    };

    const handleLogout = async (deviceId: string, deviceName: string) => {
        if (confirm(`Are you sure you want to logout "${deviceName}"? The device will be logged out and chat history will be preserved for reports.`)) {
            try {
                setActiveActionDeviceId(deviceId);
                const result = await deviceService.logoutDevice(deviceId);
                
                if (result.status === 'logged_out') {
                    if (result.reason === 'history_exists') {
                        alert(`Device logged out successfully. Chat history preserved (${result.references?.inbox || 0} messages, ${result.references?.history || 0} reports).`);
                    } else {
                        alert("Device logged out successfully!");
                    }
                } else if (result.status === 'deleted') {
                    alert("Device removed successfully!");
                } else if (result.status === 'already_logged_out') {
                    alert("Device was already logged out.");
                } else {
                    alert("Device logged out successfully!");
                }
                
                // Force refetch to ensure UI reflects DB state immediately
                fetchDevices();
            } catch (error: any) {
                console.error("Logout failed:", error);
                if (error.response?.status === 404) {
                    alert("Device not found.");
                } else {
                    alert(`Failed to logout device: ${error.response?.data?.error || 'Unknown error'}`);
                }
            } finally {
                setActiveActionDeviceId(null);
            }
        }
    };

    const handleDelete = async (deviceId: string, deviceName: string) => {
        // Legacy method - redirect to logout
        console.warn('handleDelete is deprecated, using handleLogout instead');
        await handleLogout(deviceId, deviceName);
    };

    const handleHealDevices = async () => {
        try {
            setActionLoading(true);
            const result = await deviceService.healOrphanedDevices();
            alert(result.message);
            fetchDevices();
        } catch (error) {
            console.error("Heal failed:", error);
            alert(`Failed to heal devices: ${getErrorMessage(error)}`);
        } finally {
            setActionLoading(false);
        }
    };

    const handleReconnect = async (device: Device) => {
        try {
            setActiveActionDeviceId(device.device_id);
            await deviceService.reconnectDevice(device.device_id);
            fetchDevices();
            alert("Reconnection initiated successfully!");
        } catch (error) {
            console.error("Reconnect failed:", error);
            alert(`Failed to reconnect: ${getErrorMessage(error)}`);
        } finally {
            setActiveActionDeviceId(null);
        }
    };

    const handleConnect = (device: Device) => {
        setActiveActionDeviceId(device.device_id);
        setSelectedDevice(device);
        setShowQR(true);
    };

    const handleScanSuccess = (token: string) => {
        setShowQR(false);
        setActiveSessionToken(token);
        setActiveActionDeviceId(null);
        // Force refetch to ensure UI reflects DB state immediately
        fetchDevices();
        alert("Device Connected Successfully!");
    };

    const renderDeviceCard = (device: Device) => (
        <div key={device.device_id} className="bg-white p-5 rounded-xl shadow border border-gray-100 flex flex-col justify-between">
            <div>
                <div className="flex justify-between items-start mb-2">
                    <div>
                        <h3 className="font-semibold text-lg">{device.device_name}</h3>
                        {!device.is_official && (
                            <span className="inline-block mt-1 px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded-full font-medium">
                                Web / QR Device
                            </span>
                        )}
                    </div>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        device.session_status === 'connected' ? 'bg-green-100 text-green-800' :
                        device.session_status === 'qr_generated' ? 'bg-yellow-100 text-yellow-800' :
                        device.session_status === 'orphaned' ? 'bg-orange-100 text-orange-800' :
                        device.session_status === 'disabled' ? 'bg-red-100 text-red-800' :
                        device.session_status === 'logged_out' ? 'bg-gray-100 text-gray-800' :
                        device.session_status === 'disconnected' ? 'bg-gray-100 text-gray-800' :
                            'bg-gray-100 text-gray-800'
                    }`}>
                        {device.session_status.replace('_', ' ').toUpperCase()}
                    </span>
                </div>
                <p className="text-sm text-gray-500 mb-2">{device.device_type}</p>
                {device.last_active && (
                    <p className="text-xs text-gray-400">
                        Last active: {new Date(device.last_active).toLocaleString()}
                    </p>
                )}
            </div>

            <div className="flex gap-2 mt-4 text-sm">
                {device.session_status === 'logged_out' ? (
                    <>
                        <div className="flex-1 bg-gray-50 text-gray-600 py-2 rounded text-center px-3">
                            📋 Logged Out (History Preserved)
                        </div>
                        <button
                            onClick={() => handleReconnect(device)}
                            disabled={activeActionDeviceId === device.device_id}
                            className="px-3 bg-blue-50 text-blue-700 hover:bg-blue-100 py-2 rounded transition-colors disabled:opacity-60"
                        >
                            Reconnect
                        </button>
                    </>
                ) : device.session_status === 'orphaned' ? (
                    <>
                        <button
                            onClick={() => handleReconnect(device)}
                            disabled={activeActionDeviceId === device.device_id}
                            className="flex-1 bg-orange-50 text-orange-700 hover:bg-orange-100 py-2 rounded transition-colors disabled:opacity-60"
                        >
                            Reconnect
                        </button>
                        <button
                            onClick={() => handleLogout(device.device_id, device.device_name)}
                            disabled={activeActionDeviceId === device.device_id}
                            className="px-3 bg-red-50 text-red-600 hover:bg-red-100 py-2 rounded transition-colors disabled:opacity-60"
                        >
                            Logout
                        </button>
                    </>
                ) : device.session_status === 'connected' ? (
                    <>
                        <button
                            onClick={() => setActiveSessionToken(device.device_id)}
                            disabled={activeActionDeviceId === device.device_id}
                            className="flex-1 bg-blue-50 text-blue-700 hover:bg-blue-100 py-2 rounded transition-colors disabled:opacity-60"
                        >
                            Use Device
                        </button>
                        <button
                            onClick={() => handleLogout(device.device_id, device.device_name)}
                            disabled={activeActionDeviceId === device.device_id}
                            className="px-3 bg-red-50 text-red-600 hover:bg-red-100 py-2 rounded transition-colors disabled:opacity-60"
                        >
                            Logout
                        </button>
                    </>
                ) : device.session_status === 'disabled' ? (
                    <>
                        <button
                            onClick={() => handleReconnect(device)}
                            disabled={activeActionDeviceId === device.device_id}
                            className="flex-1 bg-gray-50 text-gray-700 hover:bg-gray-100 py-2 rounded transition-colors disabled:opacity-60"
                        >
                            Enable
                        </button>
                        <button
                            onClick={() => handleLogout(device.device_id, device.device_name)}
                            disabled={activeActionDeviceId === device.device_id}
                            className="px-3 bg-red-50 text-red-600 hover:bg-red-100 py-2 rounded transition-colors disabled:opacity-60"
                        >
                            Logout
                        </button>
                    </>
                ) : (
                    <>
                        <button
                            onClick={() => handleConnect(device)}
                            disabled={activeActionDeviceId === device.device_id}
                            className="flex-1 bg-green-50 text-green-700 hover:bg-green-100 py-2 rounded transition-colors disabled:opacity-60"
                        >
                            Connect
                        </button>
                        <button
                            onClick={() => handleLogout(device.device_id, device.device_name)}
                            disabled={activeActionDeviceId === device.device_id}
                            className="px-3 bg-red-50 text-red-600 hover:bg-red-100 py-2 rounded transition-colors disabled:opacity-60"
                        >
                            Logout
                        </button>
                    </>
                )}
            </div>
        </div>
    );

    return (
        <div className="p-6 space-y-6">
            <div className="flex justify-between items-center">
                <h2 className="text-2xl font-bold text-gray-800">Linked Devices</h2>
                <div className="flex gap-2">
                    <button
                        onClick={handleHealDevices}
                        disabled={actionLoading}
                        className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg transition-colors text-sm disabled:opacity-50"
                    >
                        🔄 Heal Orphaned
                    </button>
                    <button
                        onClick={handleAddDevice}
                        disabled={actionLoading}
                        className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors disabled:opacity-50"
                    >
                        {actionLoading ? 'Adding...' : '+ Add Device'}
                    </button>
                </div>
            </div>

            {loading ? (
                <div className="text-center py-10">Loading devices...</div>
            ) : (
                <div className="space-y-8">
                    <section>
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="text-lg font-semibold text-gray-800">Unofficial Devices (Web / QR)</h3>
                            <span className="text-sm text-gray-500">{unofficialDevices.length} device{unofficialDevices.length === 1 ? '' : 's'}</span>
                        </div>
                        {unofficialDevices.length === 0 ? (
                            <div className="text-sm text-gray-500">No unofficial devices connected.</div>
                        ) : (
                            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                                {unofficialDevices.map(renderDeviceCard)}
                            </div>
                        )}
                    </section>

                    <section>
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="text-lg font-semibold text-gray-800">Official WhatsApp Device</h3>
                        </div>
                        {!officialDevice ? (
                            <div className="text-sm text-gray-500">No official WhatsApp device linked.</div>
                        ) : (
                            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                                {renderDeviceCard(officialDevice)}
                            </div>
                        )}
                    </section>
                </div>
            )}

            {showQR && selectedDevice && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-2xl p-6 max-w-md w-full relative">
                        <button
                            onClick={() => setShowQR(false)}
                            className="absolute top-4 right-4 text-gray-500 hover:text-gray-700"
                        >
                            ✕
                        </button>
                        <h3 className="text-xl font-bold mb-4 text-center">Scan QR Code</h3>
                        <QRCodeDisplay
                            deviceId={selectedDevice.device_id}
                            userId={userId}
                            onScanSuccess={handleScanSuccess}
                        />
                    </div>
                </div>
            )}

        </div>
    );
};
