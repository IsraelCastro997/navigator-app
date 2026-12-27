import { linking } from '../linking.web';
import { parseAppLink } from '../../links/appLinks';

describe('web reload', () => {
    it('keeps the real order identifier and a back destination', () => {
        expect(linking.getStateFromPath?.('/Orders/OrderDetail?orderId=order_f011', undefined)).toEqual({
            routes: [{ name: 'Orders', state: { index: 1, routes: [
                { name: 'OrdersHome' }, { name: 'OrderDetail', params: { orderId: 'order_f011' } },
            ] } }],
        });
    });
    it('retains the evidence activity when a capture screen is reloaded', () => {
        const state = linking.getStateFromPath?.('/Orders/ProofCapture?orderId=order_f011&activityCode=purchased', undefined);
        expect(JSON.stringify(state)).toContain('"activityCode":"purchased"');
        expect(JSON.stringify(state)).toContain('"orderId":"order_f011"');
    });
});
test('leaves reloaded browser order screens to React Navigation', () => {
    expect(parseAppLink('http://127.0.0.1:8080/Orders/OrderDetail?orderId=order_f011')).toBeNull();
    expect(parseAppLink('http://127.0.0.1:8080/Orders/ProofCapture?orderId=order_f011')).toBeNull();
    expect(parseAppLink('http://127.0.0.1:8080/orders/order_f011')).toMatchObject({ kind: 'order', id: 'order_f011' });
});
