import type { AxiosAdapter } from 'axios';
import type { Socket } from 'socket.io-client';
export const localAdapter: AxiosAdapter;
export function channel(id: number): Pick<Socket, 'emit' | 'on' | 'off' | 'volatile' | 'connected' | 'disconnect'>;
