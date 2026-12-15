// Company letterhead (erp4us#692) in the NovaMotion simulation: one profile
// per scope, PUT at the expected revision, logo taken from a Documents
// version. Synthetic only.
import { randomUUID } from 'node:crypto';

const root = '/v1/company-profile';
export const companyProfileRead = 'master-data.company-profile.read';
export const companyProfileWrite = 'master-data.company-profile.write';

export function companyProfilePermission(method, path) {
  if (path !== root && path !== `${root}/logo` && !path.startsWith(`${root}/`))
    return null;
  return method === 'PUT'
    ? [companyProfileRead, companyProfileWrite]
    : [companyProfileRead];
}

const line = (value, max = 120) =>
  typeof value === 'string' &&
  value.trim() === value &&
  value.length > 0 &&
  [...value].length <= max &&
  !/[\u0000-\u001f\u007f-\u009f]/u.test(value);

function validIban(value) {
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/u.test(value)) return false;
  let remainder = 0;
  for (const char of value.slice(4) + value.slice(0, 4)) {
    const digit = Number.parseInt(char, 36);
    remainder = (remainder * (digit < 10 ? 10 : 100) + digit) % 97;
  }
  return remainder === 1;
}

// Width and height of a PNG or baseline JPEG, else null.
function dimensions(bytes) {
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')))
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  for (let at = 2; at + 9 < bytes.length;) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    const size = bytes.readUInt16BE(at + 2);
    if (marker >= 0xc0 && marker <= 0xc3)
      return {
        width: bytes.readUInt16BE(at + 7),
        height: bytes.readUInt16BE(at + 5),
      };
    at += 2 + size;
  }
  return null;
}

function details(body) {
  const { address, contact_lines, bank } = body ?? {};
  if (
    !line(body?.legal_name) ||
    !address ||
    !['street', 'postal_code', 'city'].every((key) => line(address[key])) ||
    !/^[A-Z]{2}$/u.test(address.country ?? '') ||
    (contact_lines !== undefined &&
      (!Array.isArray(contact_lines) ||
        contact_lines.length > 4 ||
        !contact_lines.every((entry) => line(entry)))) ||
    (body.vat_id !== undefined &&
      !/^[A-Z]{2}[A-Z0-9]{2,13}$/u.test(body.vat_id)) ||
    (body.register_entry !== undefined && !line(body.register_entry)) ||
    (body.footer_text !== undefined && !line(body.footer_text, 160)) ||
    (body.accent_color !== undefined &&
      !/^#[0-9A-Fa-f]{6}$/u.test(body.accent_color)) ||
    (bank !== undefined &&
      (!line(bank?.bank_name) ||
        typeof bank.iban !== 'string' ||
        !validIban(bank.iban.replaceAll(' ', '').toUpperCase()) ||
        (bank.bic !== undefined &&
          !/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/u.test(bank.bic))))
  )
    return null;
  const { expected_revision: _revision, logo: _logo, ...kept } = body;
  return bank
    ? {
        ...kept,
        bank: { ...bank, iban: bank.iban.replaceAll(' ', '').toUpperCase() },
      }
    : kept;
}

export function createCompanyProfileScenario(actor, mode) {
  let profile =
    mode === 'empty'
      ? null
      : {
          id: randomUUID(),
          revision: 1,
          legal_name: 'NovaMotion International Drive Systems GmbH',
          address: {
            street: 'Musterweg 12',
            postal_code: '70173',
            city: 'Stuttgart',
            country: 'DE',
          },
          contact_lines: ['Phone +49 711 000000-0', 'sales@novamotion.example'],
          vat_id: 'DE123456789',
          register_entry: 'Amtsgericht Stuttgart HRB 000000',
          bank: {
            bank_name: 'Synthetic Bank',
            iban: 'DE89370400440532013000',
            bic: 'COBADEFFXXX',
          },
          footer_text:
            'Synthetic example company for the NovaMotion simulation',
          accent_color: '#1f6f6b',
          logo: null,
          updated_at: '2026-12-01T08:00:00Z',
          updated_by: actor,
        };
  let logoBytes = null;
  return {
    id: () => profile?.id ?? null,
    handle(method, path, query, body, documents) {
      if (method === 'GET' && path === root)
        return profile
          ? { status: 200, json: profile }
          : { status: 404, json: { code: 'company_profile_missing' } };
      if (method === 'GET' && path === `${root}/logo`) {
        if (!profile?.logo || !logoBytes) return { status: 404, json: {} };
        if (Number(query.get('revision')) !== profile.revision)
          return { status: 409, json: { code: 'stale_revision' } };
        return { png: logoBytes };
      }
      if (method === 'GET' && path === `${root}/${profile?.id}`)
        return { status: 200, json: profile };
      if (
        method === 'GET' &&
        path === `${root}/${profile?.id}/document-attach-check`
      )
        return { status: 204 };
      if (method !== 'PUT' || path !== root) return { status: 404, json: {} };
      if ((body?.expected_revision ?? -1) !== (profile?.revision ?? 0))
        return { status: 409, json: { code: 'stale_revision' } };
      const next = details(body);
      if (!next) return { status: 422, json: { code: 'invalid_profile' } };
      let logo = null;
      let bytes = null;
      if (body.logo) {
        const same =
          profile?.logo?.document_id === body.logo.document_id &&
          profile.logo.version === body.logo.version;
        if (same) {
          logo = profile.logo;
          bytes = logoBytes;
        } else {
          const version = documents.documents
            .get(body.logo.document_id)
            ?.versions.find(({ version }) => version === body.logo.version);
          const size = version && dimensions(version.bytes);
          if (!size) return { status: 422, json: { code: 'invalid_logo' } };
          logo = {
            document_id: body.logo.document_id,
            version: body.logo.version,
            media_type: 'image/png',
            ...size,
            sha256: version.sha256,
          };
          bytes = version.bytes;
        }
      }
      profile = {
        ...next,
        id: profile?.id ?? randomUUID(),
        revision: (profile?.revision ?? 0) + 1,
        logo,
        updated_at: new Date().toISOString(),
        updated_by: actor,
      };
      logoBytes = bytes;
      return { status: 200, json: profile };
    },
  };
}
