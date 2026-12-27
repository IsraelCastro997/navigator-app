import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, View, type ImageResizeMode } from 'react-native';
import { useFleetbase } from '../api';
import { Button } from './Button';
import { useTranslation } from '../i18n/useTranslation';

export const privateProofId = (url: string) => url.match(/\/v1\/mandaditos\/evidence\/(proof_[a-zA-Z0-9]+\.png)$/)?.[1];

/** Reads through the authenticated adapter; never puts bearer tokens in image URLs. */
export function PrivateProofImage({ url, resizeMode }: { url: string; resizeMode: ImageResizeMode }) {
    const { adapter } = useFleetbase();
    const { t } = useTranslation();
    const [uri, setUri] = useState<string>();
    const [open, setOpen] = useState(false);
    const id = privateProofId(url);
    useEffect(() => {
        let active = true;
        setUri(undefined);
        if (id) {
            void adapter.get(`mandaditos/evidence/${id}`, { base64: true }).then((result: { uri?: string }) => {
                if (active && result?.uri?.startsWith('data:image/png;base64,')) setUri(result.uri);
            }).catch(() => undefined);
        }
        return () => { active = false; };
    }, [adapter, id]);
    return (
        <>
            <Pressable onPress={() => setOpen(true)} disabled={!uri} accessibilityRole="button" accessibilityLabel={t('orderDetail.details.proofsCaptured', { count: 1 })} style={{ flex: 1 }}>
                {uri ? <Image source={{ uri }} resizeMode={resizeMode} style={{ width: '100%', height: '100%' }} /> : null}
            </Pressable>
            <Modal visible={open} transparent={false} onRequestClose={() => setOpen(false)}>
                <View style={{ flex: 1, backgroundColor: '#101820', padding: 20 }}>
                    {uri ? <Image source={{ uri }} resizeMode="contain" style={{ flex: 1 }} /> : null}
                    <Button onPress={() => setOpen(false)}>{t('common.close')}</Button>
                </View>
            </Modal>
        </>
    );
}
