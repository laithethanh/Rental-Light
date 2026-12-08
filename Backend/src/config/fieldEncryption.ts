import { env } from './env';
import { createFieldCipher } from '../utils/fieldCrypto';

export const idCardCipher = createFieldCipher(env.security.idCard);
export const bankAccountCipher = createFieldCipher(env.security.bankAccount);
