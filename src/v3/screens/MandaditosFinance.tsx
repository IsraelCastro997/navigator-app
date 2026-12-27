import React, { useCallback, useEffect, useState } from 'react';
import { Image } from 'react-native';
import { XStack, YStack } from 'tamagui';
import { useFleetbase } from '../api';
import { Body, Button, Field, Micro, Secondary } from '../ui';

const path = 'mandaditos/finance';
const unwrap = <T,>(value: unknown): T => ((value as { data?: T })?.data ?? value) as T;

function money(cents: number | null | undefined): string {
    if (cents == null) return 'Pendiente';
    const absolute = Math.abs(cents);
    return `${cents < 0 ? '−' : ''}$${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, '0')} MXN`;
}

type Receipt = { uuid: string; status: string; claimed_cents: number; note?: string };
type Period = { known_cents: number; pending: number };
type Movement = { id: number; kind: string; debt_cents: number; rate_cents: number | null; products_cents: number | null; cash_cents: number | null; earnings_cents: number | null; created_at: string };
type Finance = {
    currency: 'MXN';
    balance_cents: number;
    blocked: boolean;
    account: { uuid: string; bank: string; holder: string; destination: string } | null;
    earnings: Record<'today' | 'week' | 'month', Period>;
    receipts: Receipt[];
    movements: Movement[];
    notices: { id: number; kind: string; created_at: string; snapshot: string }[];
};
const periods = { today: 'Hoy', week: 'Semana', month: 'Mes' } as const;
const receiptLabels: Record<string, string> = { pending: 'Pendiente', reviewed: 'Revisado, pago sin confirmar', rejected: 'Devuelto', confirmed: 'Pago confirmado' };
const movementLabels: Record<string, string> = { delivery: 'Entrega', payment: 'Abono', correction: 'Corrección' };
const noticeLabels: Record<string, string> = { closing: 'Saldo al cierre', reminder_1: 'Primer recordatorio de deuda', reminder_2: 'Segundo aviso. La deuda vencida restringirá los pedidos.' };

export function MandaditosOfferEarnings({ orderId }: { orderId: string }) {
    const { adapter } = useFleetbase();
    const [estimate, setEstimate] = useState<{ earnings_cents: number | null }>();
    useEffect(() => {
        let mounted = true;
        setEstimate(undefined);
        adapter.get(path + '/offers/' + encodeURIComponent(orderId))
            .then((result) => { if (mounted) setEstimate(unwrap<{ earnings_cents: number | null }>(result)); })
            .catch(() => undefined);
        return () => { mounted = false; };
    }, [adapter, orderId]);
    return estimate ? <Body fontWeight="700">Ganancia estimada · {money(estimate.earnings_cents)}</Body> : null;
}

export function MandaditosFinancePanel() {
    const { adapter } = useFleetbase();
    const [finance, setFinance] = useState<Finance>();
    const [amount, setAmount] = useState('');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [image, setImage] = useState('');
    const [loadError, setLoadError] = useState(false);
    const refresh = useCallback(async () => {
        try {
            const result = unwrap<Finance>(await adapter.get(path));
            setFinance(result?.currency === 'MXN' && result.earnings ? result : undefined);
            setLoadError(false);
        } catch (error) {
            const status = (error as { status?: number }).status;
            setLoadError(status !== 404 && status !== 403);
            throw error;
        }
    }, [adapter]);

    useEffect(() => { refresh().catch(() => undefined); }, [refresh]);

    if (!finance) return loadError ? (
        <YStack gap={8} padding={12} testID="mandaditos-finance-retry">
            <Body>No se pudieron consultar las finanzas.</Body>
            <Button onPress={() => refresh().catch(() => undefined)}>Reintentar consulta</Button>
        </YStack>
    ) : null;
    const parsedPesos = Number.parseFloat(amount.replace(',', '.'));
    const claimedCents = Number.isFinite(parsedPesos) && parsedPesos > 0 ? Math.round(parsedPesos * 100) : 0;

    const send = async () => {
        if (!finance.account || claimedCents <= 0) return;
        setBusy(true);
        setMessage('');
        try {
            const picker = require('react-native-image-picker') as typeof import('react-native-image-picker');
            const photo = await picker.launchImageLibrary({ mediaType: 'photo', includeBase64: true, maxWidth: 2200, maxHeight: 2200 });
            if (photo.didCancel) return;
            const data = photo.assets?.[0]?.base64;
            if (!data) throw new Error('Selecciona una fotografía PNG o JPEG.');
            await adapter.post(path + '/receipts', { bank_uuid: finance.account.uuid, claimed_cents: String(claimedCents), image: data });
            await refresh();
            setAmount('');
            setMessage('Comprobante enviado para revisión.');
        } catch (error) {
            setMessage((error as Error).message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <YStack gap={12} padding={16} backgroundColor="$surface" borderRadius={16} borderWidth={1} borderColor="$borderColor" testID="mandaditos-finance">
            <XStack justifyContent="space-between" alignItems="center">
                <YStack>
                    <Micro fontWeight="700" color="$textSecondary" textTransform="uppercase">Mi cuenta Mandaditos</Micro>
                    <Body fontSize={18} fontWeight="800">Ganancias y saldo</Body>
                </YStack>
                <YStack paddingHorizontal={10} paddingVertical={6} borderRadius={10} backgroundColor={finance.balance_cents > 0 ? 'rgba(245, 158, 11, 0.16)' : 'rgba(34, 197, 94, 0.16)'}>
                    <Micro fontWeight="800" color={finance.balance_cents > 0 ? '$orange10' : '$green10'}>
                        {finance.balance_cents > 0 ? `Debes ${money(finance.balance_cents)}` : 'Al corriente'}
                    </Micro>
                </YStack>
            </XStack>

            {finance.blocked ? (
                <YStack padding={10} borderRadius={10} backgroundColor="rgba(239, 68, 68, 0.14)">
                    <Body fontWeight="700" tone="danger">Tu cuenta está pausada para nuevos pedidos por saldo vencido. Sube tu comprobante para reactivarla.</Body>
                </YStack>
            ) : null}

            <XStack gap={8}>
                {Object.entries(periods).map(([key, title]) => {
                    const period = finance.earnings[key as keyof Finance['earnings']];
                    return (
                        <YStack key={key} flex={1} padding={10} borderRadius={12} backgroundColor="$background" gap={2}>
                            <Micro color="$textSecondary">{title}</Micro>
                            <Body fontWeight="800" fontSize={14}>{money(period.known_cents)}</Body>
                            {period.pending ? <Micro color="$textSecondary">{period.pending} pendientes</Micro> : null}
                        </YStack>
                    );
                })}
            </XStack>

            {finance.account ? (
                <YStack padding={12} borderRadius={12} backgroundColor="$background" gap={4}>
                    <Micro fontWeight="700" color="$textSecondary" textTransform="uppercase">Cuenta para depositar</Micro>
                    <Body fontWeight="700">{finance.account.bank}</Body>
                    <Secondary>Titular: {finance.account.holder}</Secondary>
                    <Body fontWeight="700">{finance.account.destination}</Body>
                </YStack>
            ) : null}

            {finance.account && finance.balance_cents > 0 ? (
                <YStack gap={8}>
                    <Field label="Monto depositado (MXN, ej. 25)" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} testID="finance-receipt-amount" />
                    <Button disabled={claimedCents <= 0} loading={busy} onPress={() => void send()} testID="finance-upload">Subir foto del comprobante</Button>
                </YStack>
            ) : null}

            <Button variant="secondary" onPress={() => refresh().catch((error) => setMessage(error.message))}>Actualizar saldo</Button>
            {message ? <Secondary>{message}</Secondary> : null}
            {finance.notices.filter((n, idx, arr) => arr.findIndex((x) => x.kind === n.kind) === idx).map((notice) => <Body key={notice.id}>{notice.kind === 'announcement' ? JSON.parse(notice.snapshot).body : noticeLabels[notice.kind]}</Body>)}
            {finance.receipts.map((receipt) => <YStack key={receipt.uuid} gap={4} padding={10} borderRadius={10} backgroundColor="$background">
                <Body fontWeight="700">{money(receipt.claimed_cents)} · {receiptLabels[receipt.status]}</Body>
                {receipt.note ? <Secondary>{receipt.note}</Secondary> : null}
                <Button variant="secondary" onPress={async () => {
                    try {
                        const preview = unwrap<{ uri: string }>(await adapter.get(path + '/receipts/' + receipt.uuid + '/image'));
                        setImage(preview.uri);
                    } catch (error) { setMessage((error as Error).message); }
                }}>Ver comprobante</Button>
            </YStack>)}
            {image ? <YStack gap={4}><Image source={{ uri: image }} style={{ width: '100%', height: 260 }} resizeMode="contain" /><Button onPress={() => setImage('')}>Cerrar foto</Button></YStack> : null}
            {finance.movements.map((row) => <YStack key={row.id} gap={2}>
                <Body>{movementLabels[row.kind]} · {row.created_at} · Deuda {money(row.debt_cents)}</Body>
                {row.kind === 'delivery' ? <Body>Efectivo {money(row.cash_cents)} · Productos {money(row.products_cents)} · Tarifa {money(row.rate_cents)} · Ganancia {money(row.earnings_cents)}</Body> : null}
            </YStack>)}
        </YStack>
    );
}

export function MandaditosCashPanel({ orderId }: { orderId: string }) {
    const { adapter } = useFleetbase();
    const [products, setProducts] = useState('');
    const [cash, setCash] = useState('');
    const [key, setKey] = useState('');
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const parsedProducts = Number.parseFloat(products.replace(',', '.'));
    const parsedCash = Number.parseFloat(cash.replace(',', '.'));
    const productsCents = Number.isFinite(parsedProducts) && parsedProducts >= 0 ? Math.round(parsedProducts * 100) : -1;
    const cashCents = Number.isFinite(parsedCash) && parsedCash >= 0 ? Math.round(parsedCash * 100) : -1;
    const save = async () => {
        if (productsCents < 0 || cashCents < 0) return;
        setBusy(true);
        try {
            const requestKey = key || globalThis.crypto.randomUUID();
            setKey(requestKey);
            await adapter.post(path + '/orders/' + encodeURIComponent(orderId) + '/cash', {
                products_cents: String(productsCents), cash_cents: String(cashCents), request_key: requestKey,
            });
            setMessage('Efectivo y costo registrados.');
        } catch (error) { setMessage((error as Error).message); }
        finally { setBusy(false); }
    };
    return <YStack gap={8} padding={14} backgroundColor="$surface" borderRadius={14} borderWidth={1} borderColor="$borderColor" testID="mandaditos-cash">
        <Body fontWeight="700">Efectivo de la entrega</Body>
        <Field label="Costo de productos (MXN, ej. 120)" value={products} keyboardType="decimal-pad" onChangeText={(value) => { setProducts(value); setKey(''); }} />
        <Field label="Efectivo recibido (MXN, ej. 200)" value={cash} keyboardType="decimal-pad" onChangeText={(value) => { setCash(value); setKey(''); }} />
        <Button loading={busy} disabled={productsCents < 0 || cashCents < 0} onPress={() => void save()}>Registrar efectivo</Button>
        {message ? <Secondary>{message}</Secondary> : null}
    </YStack>;
}
