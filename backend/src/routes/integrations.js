const express = require('express');
const router = express.Router();
const axios = require('axios');
const { supabaseAdmin } = require('../config/supabase');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// ─── JIRA ───────────────────────────────────────────────────────────────────

// GET /api/integrations/jira/auth — start OAuth2 flow
router.get('/jira/auth', (req, res) => {
  if (process.env.MOCK_INTEGRATIONS === 'true') {
    return res.redirect(`/api/integrations/jira/callback?code=mock_jira_code&state=${req.user.id}`);
  }

  if (!process.env.JIRA_CLIENT_ID) {
    return res.redirect(`${process.env.FRONTEND_URL}/settings?jira=missing_config`);
  }
  const state = req.user.id; // use user id as state for security
  const params = new URLSearchParams({
    audience: 'api.atlassian.com',
    client_id: process.env.JIRA_CLIENT_ID,
    scope: 'read:jira-work write:jira-work offline_access',
    redirect_uri: process.env.JIRA_REDIRECT_URI,
    state,
    response_type: 'code',
    prompt: 'consent',
  });
  res.redirect(`https://auth.atlassian.com/authorize?${params.toString()}`);
});

// GET /api/integrations/jira/callback
router.get('/jira/callback', async (req, res) => {
  try {
    const { code, state: userId } = req.query;
    if (!code) return res.status(400).json({ error: 'No code received' });

    let access_token, refresh_token, expires_in;

    if (code === 'mock_jira_code' && process.env.MOCK_INTEGRATIONS === 'true') {
      access_token = 'mock_jira_token';
      refresh_token = 'mock_refresh_token';
      expires_in = 86400; // 1 day
    } else {
      const tokenRes = await axios.post('https://auth.atlassian.com/oauth/token', {
        grant_type: 'authorization_code',
        client_id: process.env.JIRA_CLIENT_ID,
        client_secret: process.env.JIRA_CLIENT_SECRET,
        code,
        redirect_uri: process.env.JIRA_REDIRECT_URI,
      });
      access_token = tokenRes.data.access_token;
      refresh_token = tokenRes.data.refresh_token;
      expires_in = tokenRes.data.expires_in;
    }

    await supabaseAdmin.from('integration_tokens').upsert({
      user_id: userId,
      provider: 'jira',
      access_token,
      refresh_token,
      expires_at: new Date(Date.now() + expires_in * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    });

    res.redirect(`${process.env.FRONTEND_URL}/settings?jira=connected`);
  } catch (err) {
    console.error('JIRA callback error:', err.response?.data || err.message);
    res.redirect(`${process.env.FRONTEND_URL}/settings?jira=error`);
  }
});

// GET /api/integrations/jira/suggestions — today's JIRA tickets
router.get('/jira/suggestions', async (req, res) => {
  try {
    const userId = req.user.id;

    const { data: tokenRow } = await supabaseAdmin
      .from('integration_tokens')
      .select('*')
      .eq('user_id', userId)
      .eq('provider', 'jira')
      .single();

    if (!tokenRow) {
      return res.json({ connected: false, suggestions: [] });
    }

    // Refresh token if expired
    let accessToken = tokenRow.access_token;
    
    // Check if Mock Token
    if (accessToken === 'mock_jira_token' && process.env.MOCK_INTEGRATIONS === 'true') {
      return res.json({
        connected: true,
        suggestions: [
          { id: 'mk1', key: 'PROJ-101', summary: 'Refactor Authentication Middleware', status: 'In Progress', type: 'Story', estimatedHours: 2, source: 'jira' },
          { id: 'mk2', key: 'PROJ-102', summary: 'Fix Dashboard Layout Shifting', status: 'In Review', type: 'Bug', estimatedHours: 1, source: 'jira' },
          { id: 'mk3', key: 'PROJ-103', summary: 'Database Migration for RBAC 2.0', status: 'In Progress', type: 'Task', estimatedHours: 3.5, source: 'jira' },
          { id: 'mk4', key: 'PROJ-104', summary: 'Integrate JIRA API Webhooks', status: 'Todo', type: 'Story', estimatedHours: 4, source: 'jira' }
        ]
      });
    }

    if (new Date(tokenRow.expires_at) < new Date()) {
      accessToken = await refreshJiraToken(userId, tokenRow.refresh_token);
    }

    // Get accessible resources (cloud IDs)
    const resourcesRes = await axios.get('https://api.atlassian.com/oauth/token/accessible-resources', {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    });

    const cloudId = resourcesRes.data[0]?.id;
    if (!cloudId) return res.json({ connected: true, suggestions: [] });

    // Search for in-progress tickets
    const jqlQuery = 'assignee = currentUser() AND status in ("In Progress", "In Review") AND updated >= -7d ORDER BY updated DESC';
    const jiraRes = await axios.get(
      `https://api.atlassian.com/ex/jira/${cloudId}/rest/api/3/search`,
      {
        params: { jql: jqlQuery, maxResults: 20, fields: 'summary,status,issuetype,priority,timespent' },
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      }
    );

    const suggestions = jiraRes.data.issues.map(issue => ({
      id: issue.id,
      key: issue.key,
      summary: issue.fields.summary,
      status: issue.fields.status.name,
      type: issue.fields.issuetype.name,
      estimatedHours: 1, // default suggestion
      source: 'jira',
    }));

    res.json({ connected: true, suggestions });
  } catch (err) {
    console.error('JIRA suggestions error:', err.response?.data || err.message);
    res.json({ connected: false, suggestions: [], error: err.message });
  }
});

// GET /api/integrations/jira/status
router.get('/jira/status', async (req, res) => {
  const { data } = await supabaseAdmin
    .from('integration_tokens')
    .select('updated_at, expires_at')
    .eq('user_id', req.user.id)
    .eq('provider', 'jira')
    .single();
  res.json({ connected: !!data, lastSync: data?.updated_at || null });
});

// DELETE /api/integrations/jira/disconnect
router.delete('/jira/disconnect', async (req, res) => {
  await supabaseAdmin
    .from('integration_tokens')
    .delete()
    .eq('user_id', req.user.id)
    .eq('provider', 'jira');
  res.json({ success: true });
});

// ─── BITBUCKET ───────────────────────────────────────────────────────────────

// GET /api/integrations/bitbucket/auth
router.get('/bitbucket/auth', (req, res) => {
  if (process.env.MOCK_INTEGRATIONS === 'true') {
    return res.redirect(`/api/integrations/bitbucket/callback?code=mock_bb_code&state=${req.user.id}`);
  }

  if (!process.env.BITBUCKET_CLIENT_ID) {
    return res.redirect(`${process.env.FRONTEND_URL}/settings?bitbucket=missing_config`);
  }
  const params = new URLSearchParams({
    client_id: process.env.BITBUCKET_CLIENT_ID,
    response_type: 'code',
    state: req.user.id,
  });
  res.redirect(`https://bitbucket.org/site/oauth2/authorize?${params.toString()}`);
});

// GET /api/integrations/bitbucket/callback
router.get('/bitbucket/callback', async (req, res) => {
  try {
    const { code, state: userId } = req.query;

    let access_token, refresh_token, expires_in;

    if (code === 'mock_bb_code' && process.env.MOCK_INTEGRATIONS === 'true') {
      access_token = 'mock_bb_token';
      refresh_token = 'mock_bb_refresh';
      expires_in = 86400; // 1 day
    } else {
      const tokenRes = await axios.post(
        'https://bitbucket.org/site/oauth2/access_token',
        new URLSearchParams({ grant_type: 'authorization_code', code }),
        {
          auth: { username: process.env.BITBUCKET_CLIENT_ID, password: process.env.BITBUCKET_CLIENT_SECRET },
        }
      );
      access_token = tokenRes.data.access_token;
      refresh_token = tokenRes.data.refresh_token;
      expires_in = tokenRes.data.expires_in;
    }

    await supabaseAdmin.from('integration_tokens').upsert({
      user_id: userId,
      provider: 'bitbucket',
      access_token,
      refresh_token,
      expires_at: new Date(Date.now() + (expires_in || 7200) * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    });

    res.redirect(`${process.env.FRONTEND_URL}/settings?bitbucket=connected`);
  } catch (err) {
    console.error('Bitbucket callback error:', err.response?.data || err.message);
    res.redirect(`${process.env.FRONTEND_URL}/settings?bitbucket=error`);
  }
});

// GET /api/integrations/bitbucket/suggestions
router.get('/bitbucket/suggestions', async (req, res) => {
  try {
    const userId = req.user.id;
    const today = new Date().toISOString().split('T')[0];

    const { data: tokenRow } = await supabaseAdmin
      .from('integration_tokens')
      .select('*')
      .eq('user_id', userId)
      .eq('provider', 'bitbucket')
      .single();

    if (!tokenRow) return res.json({ connected: false, suggestions: [] });

    let accessToken = tokenRow.access_token;
    
    // Check if Mock Token
    if (accessToken === 'mock_bb_token' && process.env.MOCK_INTEGRATIONS === 'true') {
      return res.json({
        connected: true,
        suggestions: [
          { id: 'bb1', title: 'Add Role Check to Express Middleware', repo: 'backend-core', prNumber: 'PR #42', state: 'OPEN', estimatedHours: 2, source: 'bitbucket' },
          { id: 'bb2', title: 'Refactor AuthContext Provider', repo: 'frontend-app', prNumber: 'PR #89', state: 'MERGED', estimatedHours: 1.5, source: 'bitbucket' },
          { id: 'bb3', title: 'Update CI/CD Pipeline for Supabase', repo: 'infra-config', prNumber: 'PR #12', state: 'OPEN', estimatedHours: 1, source: 'bitbucket' }
        ]
      });
    }

    if (new Date(tokenRow.expires_at) < new Date()) {
      accessToken = await refreshBitbucketToken(userId, tokenRow.refresh_token);
    }

    // Get current user info
    const userRes = await axios.get('https://api.bitbucket.org/2.0/user', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const accountId = userRes.data.account_id;

    // Fetch PRs
    const prRes = await axios.get(
      `https://api.bitbucket.org/2.0/pullrequests/${accountId}`,
      {
        params: { state: 'OPEN,MERGED', q: `updated_on >= ${today}T00:00:00+00:00` },
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    const suggestions = (prRes.data?.values || []).map(pr => {
      const linesChanged = (pr.diff_stat?.lines_added || 0) + (pr.diff_stat?.lines_removed || 0);
      let estimatedHours = 1;
      if (linesChanged < 50) estimatedHours = 0.5;
      else if (linesChanged > 200) estimatedHours = 2;

      return {
        id: pr.id,
        title: pr.title,
        repo: pr.destination?.repository?.name || 'Unknown Repo',
        prNumber: `PR #${pr.id}`,
        state: pr.state,
        estimatedHours,
        source: 'bitbucket',
      };
    });

    res.json({ connected: true, suggestions });
  } catch (err) {
    console.error('Bitbucket suggestions error:', err.response?.data || err.message);
    res.json({ connected: false, suggestions: [], error: err.message });
  }
});

// GET /api/integrations/bitbucket/status
router.get('/bitbucket/status', async (req, res) => {
  const { data } = await supabaseAdmin
    .from('integration_tokens')
    .select('updated_at')
    .eq('user_id', req.user.id)
    .eq('provider', 'bitbucket')
    .single();
  res.json({ connected: !!data, lastSync: data?.updated_at || null });
});

// DELETE /api/integrations/bitbucket/disconnect
router.delete('/bitbucket/disconnect', async (req, res) => {
  await supabaseAdmin
    .from('integration_tokens')
    .delete()
    .eq('user_id', req.user.id)
    .eq('provider', 'bitbucket');
  res.json({ success: true });
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function refreshJiraToken(userId, refreshToken) {
  const res = await axios.post('https://auth.atlassian.com/oauth/token', {
    grant_type: 'refresh_token',
    client_id: process.env.JIRA_CLIENT_ID,
    client_secret: process.env.JIRA_CLIENT_SECRET,
    refresh_token: refreshToken,
  });
  const { access_token, expires_in } = res.data;
  await supabaseAdmin.from('integration_tokens').upsert({
    user_id: userId, provider: 'jira', access_token,
    expires_at: new Date(Date.now() + expires_in * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  });
  return access_token;
}

async function refreshBitbucketToken(userId, refreshToken) {
  const res = await axios.post(
    'https://bitbucket.org/site/oauth2/access_token',
    new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }),
    { auth: { username: process.env.BITBUCKET_CLIENT_ID, password: process.env.BITBUCKET_CLIENT_SECRET } }
  );
  const { access_token, expires_in } = res.data;
  await supabaseAdmin.from('integration_tokens').upsert({
    user_id: userId, provider: 'bitbucket', access_token,
    expires_at: new Date(Date.now() + (expires_in || 7200) * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  });
  return access_token;
}

module.exports = router;
