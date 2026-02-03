import axios from 'axios';

const API_URL = 'http://localhost:8000';

export interface Device {
    device_id: string; // UUID serialized as string
    busi_user_id: string; // UUID serialized as string
    device_name: string;
    device_type: string;
    session_status: 'connected' | 'disconnected' | 'pending' | 'expired' | 'qr_generated' | 'orphaned' | 'disabled' | 'logged_out';
    qr_last_generated?: string;
    last_active?: string;
    created_at: string;
    is_active?: boolean;
    disconnected_at?: string;
    is_official?: boolean;
}

export interface DeviceSession {
    session_id: string;
    device_id: string;
    session_token: string;
    is_valid: boolean;
    expires_at: string;
    created_at: string;
}

export const deviceService = {
    getDevices: async (userId: string, status?: string) => {
        try {
            const response = await axios.get(`${API_URL}/api/devices/`, {
                params: { user_id: userId, session_status: status }
            });
            return response.data.devices || [];
        } catch (error) {
            console.error('Failed to fetch devices:', error);
            throw error;
        }
    },

    addDevice: async (userId: string, deviceName: string, deviceType: string = 'web') => {
        const response = await axios.post(`${API_URL}/api/devices/register`, {
            user_id: userId,
            device_name: deviceName,
            device_type: deviceType
        });
        return response.data;
    },

    logoutDevice: async (deviceId: string) => {
        try {
            const response = await axios.delete(`${API_URL}/api/devices/${deviceId}`);
            return response.data;
        } catch (error) {
            console.error('Failed to logout device:', error);
            throw error;
        }
    },

    deleteDevice: async (deviceId: string) => {
        // Legacy method - use logoutDevice instead
        console.warn('deleteDevice is deprecated, use logoutDevice instead');
        return await deviceService.logoutDevice(deviceId);
    },

    healOrphanedDevices: async () => {
        try {
            const response = await axios.post(`${API_URL}/api/devices/heal/orphaned`);
            return response.data;
        } catch (error) {
            console.error('Failed to heal devices:', error);
            throw error;
        }
    },

    getQRCode: async (deviceId: string, userId: string) => {
        // Try the backend first, fallback to direct engine access
        try {
            const response = await axios.get(`${API_URL}/api/devices/${deviceId}/qr`);
            return response.data;
        } catch (backendError) {
            console.warn('Backend QR failed, trying direct engine access:', backendError);
            // Fallback to direct engine access
            const response = await axios.get(`http://localhost:3001/session/${deviceId}/qr`);
            if (response.data.qr) {
                return { qr_code: response.data.qr };
            } else {
                return { qr_code: null, status: response.data.status };
            }
        }
    },

    reconnectDevice: async (deviceId: string) => {
        try {
            const response = await axios.post(`${API_URL}/api/devices/${deviceId}/disconnect`);
            return response.data;
        } catch (error) {
            console.error('Failed to reconnect device:', error);
            throw error;
        }
    },

    sendMessage: async (userId: string, receiver: string, text: string, deviceId?: string) => {
        const payload: any = {
            user_id: userId,
            receiver_number: receiver,
            message_text: text
        };

        if (deviceId) {
            payload.device_id = deviceId;
        }

        const response = await axios.post(`${API_URL}/api/unified/send-message`, payload);
        return response.data;
    }
};
