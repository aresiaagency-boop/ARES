#!/usr/bin/env python3
# Stripe simulado (solo pruebas locales): registra lo que la plataforma pide y responde como Stripe.
# Las sesiones nacen abiertas («open», sin pagar). Para simular que el cliente paga: POST /__simular/completar/<id>.
import json, re, time, urllib.parse
from http.server import BaseHTTPRequestHandler, HTTPServer
REG = '/tmp/stripe-simulado.jsonl'  # lo que la plataforma ha pedido a «Stripe»
n = {'s': 0}
SESIONES = {}
RETRASO = {'s': 0.0}  # segundos de espera en /v1/invoice_payments (para probar llamadas lentas)

def importe_total(datos):
    total = 0
    for k, v in datos.items():
        m = re.match(r'line_items\[(\d+)\]\[price_data\]\[unit_amount\]$', k)
        if m:
            total += int(v) * int(datos.get(f'line_items[{m.group(1)}][quantity]', '1'))
    return total

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _json(self, obj, code=200):
        b = json.dumps(obj).encode(); self.send_response(code); self.send_header('content-type','application/json'); self.send_header('request-id','req_mock'); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        cuerpo = self.rfile.read(int(self.headers.get('content-length', 0))).decode()
        datos = {k: v[0] for k, v in urllib.parse.parse_qs(cuerpo).items()}
        with open(REG, 'a') as f: f.write(json.dumps({'ruta': self.path, 'datos': datos, 'idem': self.headers.get('idempotency-key')}) + '\n')
        m = re.match(r'^/v1/checkout/sessions/([^/]+)/expire$', self.path)
        if m:
            s = SESIONES.get(m.group(1))
            if not s: return self._json({'error': {'message': 'No such checkout.session'}}, 404)
            s['status'] = 'expired'; s['url'] = None
            return self._json(s)
        m = re.match(r'^/__simular/retraso/([0-9.]+)$', self.path)
        if m:
            RETRASO['s'] = float(m.group(1))
            return self._json({'retraso': RETRASO['s']})
        m = re.match(r'^/__simular/completar/([^/]+)$', self.path)
        if m:
            s = SESIONES.get(m.group(1))
            if not s: return self._json({'error': {'message': 'No such checkout.session'}}, 404)
            s['status'] = 'complete'; s['payment_status'] = 'paid'; s['url'] = None
            return self._json(s)
        if self.path.startswith('/v1/checkout/sessions'):
            n['s'] += 1; sid = f'cs_test_mock{n["s"]}'
            meta = {k[9:-1]: v for k, v in datos.items() if k.startswith('metadata[')}
            SESIONES[sid] = {'id': sid, 'object': 'checkout.session', 'url': f'https://checkout.stripe.com/c/pay/{sid}', 'livemode': False,
                             'mode': datos.get('mode', ''), 'status': 'open', 'payment_status': 'unpaid', 'amount_total': importe_total(datos), 'metadata': meta}
            return self._json(SESIONES[sid])
        self._json({'error': {'message': 'no simulado'}}, 404)
    def do_GET(self):
        if self.path.startswith('/v1/checkout/sessions/'):
            sid = self.path.split('/')[4].split('?')[0]
            if sid in SESIONES: return self._json(SESIONES[sid])
            return self._json({'id': sid, 'object': 'checkout.session', 'metadata': {'app': 'ares'}, 'payment_status': 'paid', 'status': 'complete', 'livemode': False})
        if self.path.startswith('/v1/invoice_payments'):
            if RETRASO['s']: time.sleep(RETRASO['s'])
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            inv = q.get('invoice', ['in_x'])[0]
            return self._json({'object': 'list', 'has_more': False, 'url': '/v1/invoice_payments', 'data': [{'id': 'inpay_1', 'object': 'invoice_payment', 'invoice': inv, 'payment': {'type': 'payment_intent', 'payment_intent': f'pi_{inv}'}}]})
        if self.path.startswith('/v1/payouts'):
            return self._json({'object': 'list', 'has_more': False, 'url': '/v1/payouts', 'data': [{'id': 'po_1', 'object': 'payout', 'amount': 40777, 'arrival_date': int(time.time()), 'status': 'paid', 'destination': {'id': 'ba_1', 'object': 'bank_account', 'bank_name': 'CAIXABANK, S.A.', 'last4': '4321'}}]})
        self._json({'error': {'message': 'no simulado'}}, 404)
HTTPServer(('127.0.0.1', 12111), H).serve_forever()
