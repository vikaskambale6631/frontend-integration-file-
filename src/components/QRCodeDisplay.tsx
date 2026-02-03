"use client";

import React, { useEffect, useState, useRef } from 'react';
import { deviceService } from '@/services/deviceService';

interface QRCodeDisplayProps {
    deviceId: string;
    userId: string;
    onScanSuccess: (token: string) => void;
}

export default function QRCodeDisplay({ deviceId, userId, onScanSuccess }: QRCodeDisplayProps) {
    const [qrBase64, setQrBase64] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [status, setStatus] = useState<string>('initializing');
    const [error, setError] = useState<string | null>(null);
    const [simulating, setSimulating] = useState(false);

    // Use refs to control polling intervals to avoid closure staleness if needed, 
    // though simple useEffect dependency management usually suffices.
    const pollInterval = useRef<NodeJS.Timeout | null>(null);
    const onScanSuccessRef = useRef(onScanSuccess);
    onScanSuccessRef.current = onScanSuccess;

    useEffect(() => {
        let isMounted = true;
        let attempts = 0;

        const fetchQR = async () => {
            try {
                // We fetch the QR code from the backend
                // The backend acts as a proxy to the Node.js engine
                const data = await deviceService.getQRCode(deviceId, userId);

                if (isMounted) {
                    if (data.qr_code) {
                        setQrBase64(data.qr_code);
                        setStatus('scannable');
                        setLoading(false);
                    } else if (data.status === 'connected') {
                        setStatus('connected');
                        setLoading(false);
                        onScanSuccess("real_connection_success");
                        if (pollInterval.current) clearInterval(pollInterval.current);
                    } else if (data.status === 'generating') {
                        // Still generating, continue polling
                        setStatus('generating');
                    } else {
                        // No QR yet, keep polling
                        if (attempts > 10) {
                            setError('QR generation timed out');
                            setLoading(false);
                        }
                    }
                    attempts++;
                }
            } catch (err) {
                console.error("QR Fetch Error:", err);
                if (attempts > 3) {
                    setError('Failed to fetch QR code');
                    setLoading(false);
                }
                attempts++;
            }
        };

        const checkStatus = async () => {
            try {
                // We also check the device list to see if the status changed to 'connected'
                const devices = await deviceService.getDevices(userId);
                const currentDevice = devices.find((d: any) => d.device_id === deviceId);

                if (currentDevice && currentDevice.session_status === 'connected') {
                    if (isMounted) {
                        setStatus('connected');
                        // Find a session token? The device list doesn't return the token.
                        // For this flow, we might need to assume success and redirect or 
                        // just call onScanSuccess with a dummy or fetched token if available.
                        // In a real flow, usually the WebSocket pushes the token.
                        // Here we'll simulate the token or just trigger success.
                        onScanSuccess("real_connection_success");
                        // Stop polling
                        if (pollInterval.current) clearInterval(pollInterval.current);
                    }
                }
            } catch (err) {
                console.error("Status Check Error:", err);
            }
        };

        // Initial fetch
        fetchQR();

        // Start Polling
        pollInterval.current = setInterval(() => {
            if (!isMounted) return;
            // status is stale here if we rely on closure scope status
            // so we should rely on the fetch results or functional updates if needed
            // But since useEffect dependency includes status, the interval is recreated on status change.
            // Check fetching strategy:

            // 1. Check status (which triggers sync backend side)
            checkStatus();

            // 2. Fetch QR if not connected
            // We can skip this if we know we are connected from previous checks, 
            // but relying on 'status' variable inside interval requires it to be current.
            // The useEffect dependencies [status] handle this recreation.
            if (status !== 'connected') {
                fetchQR();
            }
        }, 3000); // 3 seconds interval

        return () => {
            isMounted = false;
            if (pollInterval.current) clearInterval(pollInterval.current);
        };
    }, [deviceId, userId, status, onScanSuccess]);

    const handleSimulateScan = async () => {
        setSimulating(true);
        try {
            // Fallback simulation: just trigger success after a short delay
            setTimeout(() => {
                onScanSuccessRef.current("simulated_success");
                setSimulating(false);
            }, 1000);
        } catch (err) {
            alert("Simulation failed");
            setSimulating(false);
        }
    };

    if (loading && !qrBase64) return (
        <div className="flex flex-col items-center justify-center py-10 space-y-4">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600"></div>
            <p className="text-gray-500">Generating QR Code...</p>
        </div>
    );

    if (error) return <div className="text-center text-red-500 py-10">{error}</div>;

    return (
        <div className="flex flex-col items-center space-y-6">
            <div className="bg-white p-4 rounded-xl shadow-inner border relative">
                {qrBase64 ? (
                    <div className="relative">
                        <img
                            src={qrBase64.startsWith('data:') ? qrBase64 : `data:image/png;base64,${qrBase64}`}
                            alt="WhatsApp Web QR Code"
                            className={`w-64 h-64 object-contain transition-opacity duration-300 ${status === 'connected' ? 'opacity-20' : 'opacity-100'}`}
                        />
                        {status === 'connected' && (
                            <div className="absolute inset-0 flex items-center justify-center">
                                <span className="text-green-600 font-bold text-xl">Connected!</span>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="w-64 h-64 bg-gray-100 flex items-center justify-center text-gray-400">
                        <div className="flex flex-col items-center">
                            <div className="animate-pulse">Loading QR...</div>
                        </div>
                    </div>
                )}
            </div>

            <div className="text-center space-y-2">
                <p className="text-sm text-gray-600">
                    Open WhatsApp on your phone <br />
                    Go to <strong>Settings {'>'} Linked Devices {'>'} Link a Device</strong>
                </p>
                <p className="text-xs text-blue-500">
                    *Ensure backend engine is running*
                </p>
            </div>

            {/* Hidden in production usually, but kept for fallback/debugging as requested */}
            <button
                onClick={handleSimulateScan}
                disabled={simulating || status === 'connected'}
                className="w-full py-3 bg-gray-100 text-gray-600 text-sm font-medium rounded-lg hover:bg-gray-200 transition disabled:opacity-50"
            >
                {simulating ? "Connecting..." : "Simulate Scan (Fallback)"}
            </button>
        </div>
    );
};
