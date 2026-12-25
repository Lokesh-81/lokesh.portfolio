import test from 'node:test';
import assert from 'node:assert/strict';
import { supabase } from './supabase';
import { studioAuth } from './studio-auth';
import { getProjectInitials, normalizeProjectLogoUrl, validateProjectLogo, PROJECT_LOGO_MAX_BYTES } from './project-logo-utils';
import { mergeRequiredProjects } from './project-catalog';
import { initialProjectsData } from './firebase';

class TestStorage {
  map = new Map<string,string>();
  getItem(key: string) { return this.map.get(key) ?? null; }
  setItem(key: string, value: string) { this.map.set(key, value); }
  removeItem(key: string) { this.map.delete(key); }
}

test('trusted session renews and promotes the existing tab, transient failures preserve it, revocation clears it', async () => {
  const local = new TestStorage(), session = new TestStorage();
  const names = ['window','localStorage','sessionStorage'];
  const previous = names.map(name => Object.getOwnPropertyDescriptor(globalThis,name));
  Object.defineProperties(globalThis,{
    window:{configurable:true,value:{}},localStorage:{configurable:true,value:local},sessionStorage:{configurable:true,value:session},
  });
  const rpc = supabase.rpc;
  const tokenKey = 'lokesh_studio_session_token';
  const expirationKey = 'lokesh_studio_session_expires';
  const expiration = new Date(Date.now() + 90*86400000).toISOString();
  const user = { id:'test-id',username:'Test',display_name:'Test',role:'admin' };
  let answer: any = {data:{valid:true,user,expires_at:expiration,remember_me:true},error:null};
  try {
    session.setItem(tokenKey,'test-token');
    session.setItem(expirationKey,'2000-01-01T00:00:00Z');
    (supabase as any).rpc = () => ({abortSignal:async()=>answer});
    assert.equal((await studioAuth.verifySession()).valid,true);
    assert.equal(local.getItem(tokenKey),'test-token');
    assert.equal(local.getItem(expirationKey),expiration);
    assert.equal(session.getItem(tokenKey),null);
    answer = {data:null,error:{message:'network error'}};
    assert.equal((await studioAuth.verifySession()).unavailable,true);
    assert.equal(local.getItem(tokenKey),'test-token');
    answer = {data:{valid:false},error:null};
    assert.equal((await studioAuth.verifySession()).valid,false);
    assert.equal(local.getItem(tokenKey),null);
    let rememberFlag: unknown;
    answer={data:{success:true,user,session_token:'new-test-token',expires_at:expiration},error:null};
    (supabase as any).rpc = (_:string,args:any) => {rememberFlag=args.p_remember_me;return {abortSignal:async()=>answer};};
    assert.equal((await studioAuth.login('Test','test-only-password')).success,true);
    assert.equal(rememberFlag,true);
    assert.equal(local.getItem(tokenKey),'new-test-token');
    await studioAuth.logout();
    assert.equal(local.getItem(tokenKey),null);
    assert.equal((await studioAuth.login('Test','test-only-password',false)).success,true);
    assert.equal(rememberFlag,false);
    assert.equal(session.getItem(tokenKey),'new-test-token');
    assert.equal(local.getItem(tokenKey),null);
  } finally {
    (supabase as any).rpc = rpc;
    names.forEach((name,i) => previous[i] ? Object.defineProperty(globalThis,name,previous[i]!) : delete (globalThis as any)[name]);
  }
});

test('project logo URL accepts HTTPS and rejects unsafe schemes and credentials', () => {
  assert.equal(normalizeProjectLogoUrl(' https://example.com/logo.png '),'https://example.com/logo.png');
  for (const bad of ['javascript:alert(1)','data:image/png;base64,abc','http://example.com/x','https://user:pass@example.com/logo']) assert.equal(normalizeProjectLogoUrl(bad),'');
  assert.equal(getProjectInitials('Lumora AI'),'LA');
  assert.equal(getProjectInitials(''),'P');
});
test('logo signature validation rejects spoofed media and oversized files', async () => {
  const png = new Blob([new Uint8Array([137,80,78,71,13,10,26,10])],{type:'image/png'});
  await validateProjectLogo(png);
  await assert.rejects(validateProjectLogo(new Blob(['not an image'],{type:'image/png'})), /does not match/);
  await assert.rejects(validateProjectLogo(new Blob(['<svg/>'],{type:'image/svg+xml'})), /Use PNG/);
  await assert.rejects(validateProjectLogo({type:'image/jpeg',size:PROJECT_LOGO_MAX_BYTES+1,slice:()=>new Blob()}), /5 MB/);
});
test('required project merge retains separately saved logo and cover image', () => {
  const p=initialProjectsData[0];
  const merged=mergeRequiredProjects([{...p,logoUrl:'https://example.com/logo.png',image:'https://example.com/cover.jpg'}]);
  const found=merged.find(item=>item.id===p.id)!;
  assert.equal(found.logoUrl,'https://example.com/logo.png');
  assert.equal(found.image,'https://example.com/cover.jpg');
});
