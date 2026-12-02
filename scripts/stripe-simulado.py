#!/usr/bin/env python3
# Stripe simulado (solo pruebas locales): registra lo que la plataforma pide y responde como Stripe.
import json, time, urllib.parse
from http.server import BaseHTTPRequestHandler, HTTPServer
REG = '/tmp/stripe-simulado.jsonl'  # lo que la plataforma ha pedido a «Stripe»
n = {'s': 0}
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _json(self, obj, code=200):
        b = json.dumps(obj).encode(); self.send_response(code); self.send_header('content-type','application/json'); self.send_header('request-id','req_mock'); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        cuerpo = self.rfile.read(int(self.headers.get('content-length', 0))).decode()
        datos = urllib.parse.parse_qs(cuerpo)
        with open(REG, 'a') as f: f.write(json.dumps({'ruta': self.path, 'datos': {k: v[0] for k, v in datos.items()}, 'idem': self.headers.get('idempotency-key')}) + '\n')
        if self.path.startswith('/v1/checkout/sessions'):
            n['s'] += 1; sid = f'cs_test_mock{n["s"]}'
            return self._json({'id': sid, 'object': 'checkout.session', 'url': f'https://checkout.stripe.com/c/pay/{sid}', 'livemode': False, 'mode': datos.get('mode', [''])[0]})
        self._json({'error': {'message': 'no simulado'}}, 404)
    def do_GET(self):
        if self.path.startswith('/v1/checkout/sessions/'):
            sid = self.path.split('/')[4].split('?')[0]
            return self._json({'id': sid, 'object': 'checkout.session', 'metadata': {'app': 'ares'}, 'payment_status': 'paid', 'status': 'complete', 'livemode': False})
        if self.path.startswith('/v1/payouts'):
            return self._json({'object': 'list', 'has_more': False, 'url': '/v1/payouts', 'data': [{'id': 'po_1', 'object': 'payout', 'amount': 40777, 'arrival_date': int(time.time()), 'status': 'paid', 'destination': {'id': 'ba_1', 'object': 'bank_account', 'bank_name': 'CAIXABANK, S.A.', 'last4': '4321'}}]})
        self._json({'error': {'message': 'no simulado'}}, 404)
HTTPServer(('127.0.0.1', 12111), H).serve_forever()
