import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { XStack, YStack } from 'tamagui';
import { useFleetbase } from '../api';
import { Body, Button, Micro, Secondary } from '../ui';

type Signals = { active: boolean; tracking_url: string | null; arrived_at: string | null; emergency_at: string | null; support_at: string | null; dwell_seconds: number | string | null };

const MANDADITOS_STEPS: { code: string; label: string; tip: string }[] = [
    { code: 'started', label: 'Aceptado', tip: 'Dirígete a la tienda y presiona el botón de abajo para marcar "En tienda".' },
    { code: 'at_store', label: 'En tienda', tip: 'Ya estás en la tienda. Presiona el botón de abajo cuando empieces a comprar.' },
    { code: 'shopping', label: 'Comprando', tip: 'Compra los productos del pedido y toma foto del ticket al terminar.' },
    { code: 'purchased', label: 'Compra realizada', tip: 'Ticket listo. Presiona el botón de abajo para marcar "En camino" hacia el cliente.' },
    { code: 'enroute', label: 'En camino', tip: 'Lleva el mandadito al domicilio, avisa con "Ya estoy cerca / Ya llegué", cobra en efectivo y toma la foto de entrega.' },
    { code: 'completed', label: 'Entregado', tip: 'Pedido completado y registrado. ¡Buen trabajo!' },
];

function MandaditosStepGuide({ status }: { status: string }) {
    const normalized = String(status || '').toLowerCase();
    const index = MANDADITOS_STEPS.findIndex((s) => s.code === normalized);
    const current = index >= 0 ? MANDADITOS_STEPS[index] : null;
    const stepNumber = index >= 0 ? index + 1 : 0;

    return (
        <YStack gap="$2.5" padding="$3.5" backgroundColor="$surface" borderRadius={16} borderWidth={1} borderColor="$primary">
            <XStack justifyContent="space-between" alignItems="center">
                <Micro fontWeight="800" color="$primary" textTransform="uppercase">
                    {current ? `Paso ${stepNumber} de ${MANDADITOS_STEPS.length} · ${current.label}` : `Estado actual: ${status || 'Pendiente'}`}
                </Micro>
            </XStack>
            <XStack gap="$1.5">
                {MANDADITOS_STEPS.map((step, i) => (
                    <YStack
                        key={step.code}
                        flex={1}
                        height={6}
                        borderRadius={999}
                        backgroundColor={i <= index ? '$primary' : '$borderColor'}
                    />
                ))}
            </XStack>
            <Body fontWeight="700" fontSize={14}>
                {current ? current.tip : 'Revisa los detalles del pedido y usa el botón de abajo para avanzar al siguiente paso.'}
            </Body>
        </YStack>
    );
}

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

    return (
        <YStack gap="$3">
            <MandaditosStepGuide status={status} />
            {signals?.active ? (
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
            ) : message ? <Body>{message}</Body> : null}
        </YStack>
    );
}
