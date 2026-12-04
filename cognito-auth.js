/* English Speaking Pro V1.7 · Cognito authorization-code + PKCE SPA adapter.
   No password is handled by this application. Tokens stay in this tab sessionStorage.
   Protect any private server resources with server-side Cognito JWT authorization; hiding
   the static app in a browser is not an access-control boundary for static GitHub assets.
*/
(() => {
  'use strict';
  const c = window.ESP_COGNITO_CONFIG || {};
  const $ = id => document.getElementById(id);
  const txKey = 'esp.cognito.v1.pkce';
  const sessKey = 'esp.cognito.v1.session';
  const origin = new URL(location.href).origin;
  const redirect = c.redirectUri || '';
  const domain = String(c.domain || '').replace(/\/+$/, '');
  const status = message => { if ($('esp-auth-msg')) $('esp-auth-msg').textContent = message; };
  const safeUrl = () => { if (location.search.includes('code=') || location.search.includes('error=')) {
    history.replaceState({}, '', location.pathname + (location.hash || ''));
  }};
  const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const rand = count => { const b = new Uint8Array(count); crypto.getRandomValues(b); return b64url(b); };
  async function sha256b64(text) {
    return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
  }
  function validConfig() {
    try {
      const u = new URL(domain);
      const r = new URL(redirect);
      const s = new URL(c.signOutUri);
      return u.protocol === 'https:' && r.protocol === 'https:' && r.origin === origin &&
        s.protocol === 'https:' && /^[a-zA-Z0-9]+$/.test(c.clientId || '') &&
        !(c.clientId || '').includes('PASTE_');
    } catch { return false; }
  }
  async function login(provider) {
    if (!validConfig()) {status('Setup needed: paste the Cognito App Client ID into cognito-config.js, then redeploy.');return;}
    if (!crypto.subtle) {status('HTTPS is required for secure sign-in.');return;}
    const verifier = rand(64), state = rand(24), challenge = await sha256b64(verifier);
    sessionStorage.setItem(txKey, JSON.stringify({verifier, state, at:Date.now()}));
    const url = new URL(domain + '/oauth2/authorize');
    for (const [key,value] of Object.entries({client_id:c.clientId,redirect_uri:redirect,
      response_type:'code',scope:c.scope||'openid email profile',state,
      code_challenge:challenge,code_challenge_method:'S256'})) url.searchParams.set(key,value);
    if (provider === 'Google') url.searchParams.set('identity_provider', 'Google');
    location.assign(url.toString());
  }
  async function getUserInfo(accessToken) {
    const res = await fetch(domain + '/oauth2/userInfo', {
      headers:{Authorization:'Bearer '+accessToken}, cache:'no-store'
    });
    if (!res.ok) throw new Error('Login session could not be verified ('+res.status+').');
    const user = await res.json();
    if (!user || !user.sub) throw new Error('Cognito user identity is missing.');
    return user;
  }
  async function exchangeCode(code, verifier) {
    const body = new URLSearchParams({grant_type:'authorization_code',client_id:c.clientId,
      redirect_uri:redirect,code,code_verifier:verifier});
    const res = await fetch(domain+'/oauth2/token', {method:'POST',
      headers:{'Content-Type':'application/x-www-form-urlencoded'},body,cache:'no-store'});
    const data = await res.json().catch(()=>({}));
    if (!res.ok || !data.access_token) {
      throw new Error('Code exchange failed: '+(data.error_description || data.error || res.status)+
        '. Sign in again from this app, not from the AWS View login page.');
    }
    return {...data, expiresAt:Date.now()+Math.max(0,(data.expires_in||3600)-30)*1000};
  }
  async function refresh(tokens) {
    if (!tokens.refresh_token) return null;
    const body = new URLSearchParams({grant_type:'refresh_token',client_id:c.clientId,
      refresh_token:tokens.refresh_token});
    const res = await fetch(domain+'/oauth2/token', {method:'POST',
      headers:{'Content-Type':'application/x-www-form-urlencoded'},body,cache:'no-store'});
    const data = await res.json().catch(()=>({}));
    if (!res.ok || !data.access_token) return null;
    return {...tokens,...data,refresh_token:data.refresh_token||tokens.refresh_token,
      expiresAt:Date.now()+Math.max(0,(data.expires_in||3600)-30)*1000};
  }
  function readSession() {try{return JSON.parse(sessionStorage.getItem(sessKey)||'null')}catch{return null}}
  function sessionWrite(tokens) {sessionStorage.setItem(sessKey,JSON.stringify(tokens));}
  function showApp(user) {
    if (window.ESP_AUTH) return;
    window.ESP_AUTH = {user};
    document.documentElement.classList.add('esp-authenticated');
    const label = $('esp-account-name');
    if(label) label.textContent = user.name || user.email || 'Signed in';
    $('esp-logout')?.addEventListener('click',logout);
    $('esp-import-progress')?.addEventListener('click',importOldProgress);
    window.ESP_START_LEARNING_APP();
  }
  function importOldProgress() {
    const user = window.ESP_AUTH?.user;
    if(!user?.sub) return;
    const prefix='esp.user.'+encodeURIComponent(user.sub)+'.';
    if(!localStorage.getItem('esp.progress') && !localStorage.getItem('esp.savedWordData')) {
      alert('No previous V1.5 progress was found on this browser.');return;
    }
    if(!confirm('Import your old progress and saved words from this browser into this account? Current account progress will be overwritten. Gemini API keys will NOT be imported.'))return;
    for(const key of ['progress','savedWordData','dailyHistory']){
      const value=localStorage.getItem('esp.'+key);
      if(value!==null)localStorage.setItem(prefix+key,value);
    }
    alert('Old progress imported. Reloading your account…');location.reload();
  }
  function logout() {
    sessionStorage.removeItem(sessKey);
    sessionStorage.removeItem(txKey);
    // Redirect to Cognito logout to close the managed login cookie session.
    const u = new URL(domain+'/logout');
    u.searchParams.set('client_id',c.clientId);
    u.searchParams.set('logout_uri',c.signOutUri);
    location.assign(u.toString());
  }
  async function init() {
    $('esp-login-google')?.addEventListener('click', () => login('Google').catch(e => status(e.message)));
    $('esp-login-email')?.addEventListener('click', () => login('Cognito').catch(e => status(e.message)));
    if(!validConfig()) {
      safeUrl();status('Set your Cognito App Client ID in cognito-config.js before uploading.');return;
    }
    const args = new URLSearchParams(location.search);
    const error=args.get('error'), code=args.get('code'), state=args.get('state');
    safeUrl(); // remove the one-time code from address bar immediately
    if(error) {status('Cognito sign-in was not completed: '+(args.get('error_description')||error));return;}
    if(code) {
      const txn=(()=>{try{return JSON.parse(sessionStorage.getItem(txKey)||'null')}catch{return null}})();
      sessionStorage.removeItem(txKey);
      if(!txn || txn.state!==state || Date.now()-txn.at>10*60*1000) {
        status('This sign-in was not started by the updated app. Use Google Login or Email Login below to begin a new secure sign-in.');
        return;
      }
      status('Completing your secure Cognito sign-in…');
      try {
        const tokens=await exchangeCode(code,txn.verifier);
        const user=await getUserInfo(tokens.access_token);
        sessionWrite(tokens);showApp(user);
      } catch(e) {status(e.message);}
      return;
    }
    let tokens=readSession();
    if(tokens) {
      status('Checking your login session…');
      try {
        if(!tokens.access_token || Date.now()>tokens.expiresAt) tokens=await refresh(tokens);
        if(tokens?.access_token) {
          const user=await getUserInfo(tokens.access_token);
          sessionWrite(tokens);showApp(user);return;
        }
      } catch(e) {status('Session expired: '+e.message);}
      sessionStorage.removeItem(sessKey);
    }
    status('Choose Google or Email to sign in securely.');
  }
  init().catch(e=>status('Sign-in could not start: '+e.message));
})();
