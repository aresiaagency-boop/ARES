import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import type { NextAuthOptions } from 'next-auth';
import { getServerSession } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import CredentialsProvider from 'next-auth/providers/credentials';
import { redirect } from 'next/navigation';

// La consola es solo para el owner: entra con Google (proyecto aresiasystems) o con OWNER_PASSWORD.

export const owners = () => (process.env.OWNER_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
export const googleListo = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

function igual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: 'jwt', maxAge: 60 * 60 * 12 },
  pages: { signIn: '/login', error: '/login' },
  providers: [
    ...(googleListo() ? [GoogleProvider({ clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET! })] : []),
    CredentialsProvider({
      id: 'owner',
      name: 'Clave del owner',
      credentials: { email: { label: 'Email', type: 'email' }, password: { label: 'Clave', type: 'password' } },
      async authorize(c) {
        const clave = process.env.OWNER_PASSWORD ?? '';
        const email = (c?.email ?? '').trim().toLowerCase();
        if (clave.length < 12 || !owners().includes(email)) return null;
        return igual(c?.password ?? '', clave) ? { id: email, email, name: 'Owner' } : null;
      },
    }),
  ],
  callbacks: {
    async signIn({ user }) {
      return owners().includes((user.email ?? '').toLowerCase());
    },
  },
};

export async function sesionOwner() {
  const s = await getServerSession(authOptions);
  const email = s?.user?.email?.toLowerCase();
  return email && owners().includes(email) ? { email } : null;
}

export async function exigirOwner() {
  const s = await sesionOwner();
  if (!s) redirect('/login');
  return s;
}
