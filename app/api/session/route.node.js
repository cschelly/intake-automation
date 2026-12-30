import { signIn, signOut } from '../../../src/api.mjs';
export const POST = request => signIn(request);
export const DELETE = request => signOut(request);
