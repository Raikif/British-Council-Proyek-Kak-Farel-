import { NextResponse } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import { getSystemConfigCollection } from '@/lib/db';
import { encryptSecret } from '@/lib/secrets';
import { getAuditLogsCollection } from '@/lib/db';


export const GET = withAuth(async () => {
  const __c = await getSystemConfigCollection();
  const config = await __c.findOne({ _id: 'config' as any });
  const groq = config?.groq_settings ?? {};
  return json({
    api_key: '',
    has_api_key: Boolean(groq.api_key_encrypted),
    active_model: groq.active_model || 'llama-3.3-70b-versatile',
    temperature: groq.temperature ?? 0.3,
  });
}, ['super_admin']);

export const PUT = withAuth(async (req, user) => {
  const body = await req.json();
  const apiKey = typeof body.api_key === 'string' ? body.api_key.trim() : '';
  const { active_model, temperature } = body;
  const allowedModels = ['llama-3.3-70b-versatile', 'llama3-70b-8192', 'mixtral-8x7b-32768', 'gemma2-9b-it'];
  const numericTemperature = Number(temperature);
  if (active_model && !allowedModels.includes(active_model)) return json({ error: 'Model Groq tidak valid' }, 400);
  if (temperature !== undefined && (!Number.isFinite(numericTemperature) || numericTemperature < 0 || numericTemperature > 2)) {
    return json({ error: 'Temperature harus berada pada rentang 0-2' }, 400);
  }

  const update: Record<string, unknown> = {};
  if (apiKey) update['groq_settings.api_key_encrypted'] = encryptSecret(apiKey);
  if (active_model) update['groq_settings.active_model'] = active_model;
  if (temperature !== undefined) update['groq_settings.temperature'] = numericTemperature;

  const sc = await getSystemConfigCollection();
  const config = await sc.findOne({ _id: 'config' as any });
  if (config) {
    await sc.updateOne({ _id: 'config' as any }, { $set: update });
  } else {
    await sc.insertOne({
      _id: 'config' as any,
      groq_settings: {
        api_key_encrypted: apiKey ? encryptSecret(apiKey) : '',
        active_model: active_model || 'llama-3.3-70b-versatile',
        temperature: temperature ?? 0.3,
      },
      audit_logs: {},
    });
  }

  const auditLogs = await getAuditLogsCollection();
  await auditLogs.insertOne({
    admin_id: user.userId,
    action: 'UPDATE_GROQ_SETTINGS',
    target: 'groq_settings',
    timestamp: new Date().toISOString(),
    details: `Admin ${user.name} memperbarui konfigurasi Groq${apiKey ? ' dan mengganti API key' : ''}`,
  });

  return json({ ok: true });
}, ['super_admin']);

