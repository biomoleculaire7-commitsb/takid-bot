// جلسة WhatsApp محفوظة في KV (ملفات ولا MongoDB) — نفس فكرة useMultiFileAuthState تاع Baileys
import { BufferJSON, initAuthCreds, proto } from '@whiskeysockets/baileys';

export async function useKVAuthState(kv, prefix = 'wa:') {
  const read = async (k) => {
    const raw = await kv.get(prefix + k);
    return raw ? JSON.parse(raw, BufferJSON.reviver) : null;
  };
  const write = (k, v) => kv.set(prefix + k, JSON.stringify(v, BufferJSON.replacer));

  const creds = (await read('creds')) || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const out = {};
          await Promise.all(ids.map(async (id) => {
            let v = await read(`${type}-${id}`);
            if (type === 'app-state-sync-key' && v) v = proto.Message.AppStateSyncKeyData.fromObject(v);
            if (v !== null && v !== undefined) out[id] = v;
          }));
          return out;
        },
        set: async (data) => {
          for (const type in data) {
            for (const id in data[type]) {
              const v = data[type][id];
              if (v) await write(`${type}-${id}`, v);
              else await kv.del(`${prefix}${type}-${id}`);
            }
          }
        },
        clear: async () => kv.delPrefix(prefix),
      },
    },
    saveCreds: () => write('creds', creds),
    logout: () => kv.delPrefix(prefix),
  };
}
