import { apiFetch } from "./http";
import { endpoints } from "@/config/endpoints";
import { DeviceRegistration } from "@/types/push";

export const registerDevice = (dto: DeviceRegistration) =>
  apiFetch<void>(endpoints.push.register, {
    method: "POST",
    body: JSON.stringify(dto),
  });

export const unregisterDevice = (deviceId: string) =>
  apiFetch<void>(endpoints.push.unregister, {
    method: "POST",
    body: JSON.stringify({ deviceId }),
  });
