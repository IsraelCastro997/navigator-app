import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { XStack, YStack } from 'tamagui';
import { useFleetbase } from '../api';
import { Body, Button, Micro, Secondary } from '../ui';

type Signals = { active: boolean; tracking_url: string | null; arrived_at: string | null; emergency_at: string | null; support_at: string | null; dwell_seconds: number | string | null };

export function MandaditosDelivery({ orderId, status, onSupport }: { orderId: string; status: string; onSupport?: () => void }) {
    const { adapter } = useFleetbase();
    const [signals, setSignals] = useState<Signals>();
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const path = 'mandaditos/orders/' + encodeURIComponent(orderId) + '/signals';
    useEffect(() => {
        let mounted = true;
        adapter.get(path).then((result: unknown) => {
            if (mounted) setSignals(((result as { data?: Signals }).data ?? result) as Signals);
        }).catch(() => { if (mounted) setMessage('No se pudo consultar el estado de seguimiento.'); });
        return () => { mounted = false; };
    }, [adapter, path, status]);

    async function send(action: string) {
        if (busy) return;
        setBusy(true);
        setMessage('');
        try {
            const result = await adapter.post(path, { action });
            setSignals(((result as { data?: Signals }).data ?? result) as Signals);
            setMessage('Aviso enviado al equipo de Mandaditos.');
            if (action === 'support') onSupport?.();
        } catch {
            setMessage('No se pudo enviar el aviso. Revisa tu conexión e intenta de nuevo.');
        } finally {
            setBusy(false);
        }
    }

    if (!signals?.active) return message ? <Body>{message}</Body> : null;
    return (
        <YStack gap="$3" padding="$3.5" backgroundColor="$surface" borderRadius={16} borderWidth={1} borderColor="$borderColor">
            <YStack gap="$1">
                <Micro fontWeight="700" color="$textSecondary" textTransform="uppercase">Seguimiento y ayuda</Micro>
                <Secondary>Avisa al cliente cuando llegues o pide apoyo si tienes algún inconveniente.</Secondary>
            </YStack>

            {status === 'enroute' && !signals.arrived_at ? (
                <Button disabled={busy} onPress={() => send('arrived')}>
                    Ya estoy cerca / Ya llegué
                </Button>
            ) : null}

            {signals.arrived_at ? (
                <XStack padding="$2.5" borderRadius={10} backgroundColor="rgba(34, 197, 94, 0.14)" alignItems="center">
                    <Body fontWeight="700" color="$green10">✓ Llegada avisada al cliente</Body>
                </XStack>
            ) : null}

            {signals.tracking_url ? (
                <Button variant="secondary" onPress={() => Linking.openURL(signals.tracking_url!)}>
                    Ver enlace de seguimiento del cliente
                </Button>
            ) : null}

            <XStack gap="$2">
                <YStack flex={1}>
                    <Button variant="secondary" disabled={busy} onPress={() => send('support')}>
                        Pedir soporte
                    </Button>
                </YStack>
                <YStack flex={1}>
                    <Button variant="destructive" disabled={busy} onPress={() => send(signals.emergency_at ? 'resolve_emergency' : 'emergency')}>
                        {signals.emergency_at ? 'Finalizar emergencia' : 'Emergencia'}
                    </Button>
                </YStack>
            </XStack>

            {signals.emergency_at ? (
                <YStack padding="$2.5" borderRadius={10} backgroundColor="rgba(239, 68, 68, 0.14)">
                    <Body fontWeight="700" tone="danger">Emergencia activa: administración está viendo tu ubicación mientras el pedido siga activo.</Body>
                </YStack>
            ) : null}

            {message ? <Secondary>{message}</Secondary> : null}
        </YStack>
    );
}
