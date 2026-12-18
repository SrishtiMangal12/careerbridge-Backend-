function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeLink(value) {
  try {
    const url = new URL(String(value));
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '#';
  } catch (error) {
    return '#';
  }
}

function layout(title, body) {
  return `<!doctype html>
<html>
  <body style="margin:0;background:#F5F7FB;font-family:Inter,Arial,sans-serif;color:#172B4D;">
    <div style="max-width:560px;margin:24px auto;background:#ffffff;border:1px solid #E5EAF1;border-radius:16px;overflow:hidden;">
      <div style="background:#142B4A;color:#ffffff;padding:20px 24px;">
        <div style="font-size:18px;font-weight:700;">Career Bridge</div>
        <div style="font-size:12px;opacity:0.8;margin-top:4px;">Connecting Students, Colleges & Opportunities</div>
      </div>
      <div style="padding:24px;">
        <h1 style="font-size:20px;margin:0 0 12px;">${title}</h1>
        <div style="font-size:14px;line-height:1.6;color:#172B4D;">${body}</div>
      </div>
    </div>
  </body>
</html>`;
}

function resetEmail({ name, link }) {
  return {
    subject: 'Reset your Career Bridge password',
    html: layout('Reset your password', `<p>Hello ${escapeHtml(name)},</p><p>Use the link below to choose a new password. It expires in 30 minutes.</p><p><a href="${escapeHtml(safeLink(link))}" style="display:inline-block;background:#356AE6;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;">Reset password</a></p>`),
  };
}

function opportunityEmail({ name, title, company, deadline, link }) {
  return {
    subject: `New opportunity: ${title}`,
    html: layout('A new opportunity is open', `<p>Hello ${escapeHtml(name)},</p><p><strong>${escapeHtml(title)}</strong> at ${escapeHtml(company)} is now open. The application deadline is ${escapeHtml(deadline)}.</p><p><a href="${escapeHtml(safeLink(link))}">View the opportunity</a></p>`),
  };
}

function reminderEmail({ name, title, company, deadline, link }) {
  return {
    subject: `Deadline in 24 hours: ${title}`,
    html: layout('Application deadline reminder', `<p>Hello ${escapeHtml(name)},</p><p>The deadline for <strong>${escapeHtml(title)}</strong> at ${escapeHtml(company)} is ${escapeHtml(deadline)}. You have not applied yet.</p><p><a href="${escapeHtml(safeLink(link))}">Review and apply</a></p>`),
  };
}

function applicationEmail({ name, title, status, remarks }) {
  const note = remarks ? `<p>Remarks: ${escapeHtml(remarks)}</p>` : '';
  return {
    subject: `Application update: ${title}`,
    html: layout('Your application was updated', `<p>Hello ${escapeHtml(name)},</p><p>Your application for <strong>${escapeHtml(title)}</strong> is now <strong>${escapeHtml(status)}</strong>.</p>${note}`),
  };
}

function assessmentEmail({ name, title, link }) {
  return {
    subject: `Mock assessment available: ${title}`,
    html: layout('A mock assessment is available', `<p>Hello ${escapeHtml(name)},</p><p><strong>${escapeHtml(title)}</strong> is now available on Career Bridge. Rounds unlock only after you pass the previous round.</p><p><a href="${escapeHtml(safeLink(link))}">Open assessments</a></p>`),
  };
}

module.exports = {
  resetEmail,
  opportunityEmail,
  reminderEmail,
  applicationEmail,
  assessmentEmail,
  escapeHtml,
  safeLink,
};
