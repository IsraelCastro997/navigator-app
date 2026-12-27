import React, { useCallback, useEffect, useState } from 'react';
import { YStack } from 'tamagui';
import { useFleetbase } from '../../api';
import { Body, Button, Field } from '../../ui';

const fields = {
    products: 'Cantidad de productos',
    wait_minutes: 'Minutos de espera',
    weight_grams: 'Peso en gramos',
    volume_cm3: 'Volumen en cm³',
};

type Rate = { id: number; action: string; amount_cents: number; currency: string };
const unwrap = <T,>(response: unknown): T => ((response as { data?: T })?.data ?? response) as T;

export function MandaditosRate({ orderId, editable }: { orderId: string; editable: boolean }) {
    const { adapter } = useFleetbase();
    const [rate, setRate] = useState<Rate | null>(null);
    const [visible, setVisible] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [fieldsValue, setFieldsValue] = useState<Record<string, string>>({});
    const [fragile, setFragile] = useState(false);
    const [urgent, setUrgent] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [requestKey, setRequestKey] = useState('');
    const path = 'mandaditos/orders/' + encodeURIComponent(orderId) + '/rates';
    const refresh = useCallback(async () => {
        const response = unwrap<{ current: Rate | null }>(await adapter.get(path));
        setRate(response.current);
        setVisible(true);
    }, [adapter, path]);

    useEffect(() => {
        refresh().catch(() => setVisible(false));
    }, [refresh]);

    const report = async () => {
        setBusy(true);
        setError('');
        try {
            const facts = Object.fromEntries(Object.keys(fields).map((key) => [key, fieldsValue[key] ?? '']));
            const key = requestKey || globalThis.crypto.randomUUID();
            setRequestKey(key);
            const result = unwrap<Rate>(await adapter.post(path, {
                action: 'adjustment', request_key: key, reason: fieldsValue.reason ?? '', facts: { ...facts, fragile, urgent },
            }));
            setRate(result);
            setRequestKey('');
            setShowForm(false);
        } catch (failure) {
            setError((failure as Error).message || 'No se pudo enviar el ajuste.');
        } finally {
            setBusy(false);
        }
    };

    if (!visible) return null;
    return (
        <YStack gap={8} padding={12} borderRadius={12} backgroundColor="$surface" testID="mandaditos-order-rate">
            <Body fontWeight="700">Tarifa del servicio</Body>
            {rate ? (
                <Body>
                    {`$${Math.floor(rate.amount_cents / 100)}.${String(rate.amount_cents % 100).padStart(2, '0')} ${rate.currency}`}
                    {rate.action === 'confirmed' ? ' · Confirmada' : ' · Pendiente de confirmación. Espera antes de comprar.'}
                </Body>
            ) : <Body>Sin cotización registrada.</Body>}
            <Button onPress={() => refresh().catch((failure) => setError(failure.message))}>Actualizar tarifa</Button>
            {editable && rate && !showForm ? <Button onPress={() => setShowForm(true)}>Reportar ajuste</Button> : null}
            {editable && showForm ? (
                <YStack gap={8}>
                    {Object.entries(fields).map(([key, label]) => (
                        <Field key={key} label={label} value={fieldsValue[key] ?? ''} keyboardType="numeric"
                            onChangeText={(value) => { setRequestKey(''); setFieldsValue((before) => ({ ...before, [key]: value })); }} />
                    ))}
                    <Button onPress={() => { setRequestKey(''); setFragile(!fragile); }}>{fragile ? 'Frágil · Sí' : 'Frágil · No'}</Button>
                    <Button onPress={() => { setRequestKey(''); setUrgent(!urgent); }}>{urgent ? 'Urgente · Sí' : 'Urgente · No'}</Button>
                    <Field label="Motivo del ajuste" value={fieldsValue.reason ?? ''} onChangeText={(value) => {
                        setRequestKey('');
                        setFieldsValue((before) => ({ ...before, reason: value }));
                    }} />
                    <Button loading={busy} onPress={() => void report()}>Enviar para confirmación</Button>
                </YStack>
            ) : null}
            {error ? <Body tone="danger">{error}</Body> : null}
        </YStack>
    );
}
