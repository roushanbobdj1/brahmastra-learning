import assert from 'node:assert/strict';
const media = Object.assign(new EventTarget(), {matches:false});
const browser = Object.assign(new EventTarget(), {matchMedia:()=>media});
Object.defineProperty(globalThis,'window',{value:browser});
Object.defineProperty(globalThis,'navigator',{value:{standalone:false},configurable:true});
const flags = new Map();
browser.localStorage = {
  getItem: key => flags.get(key) ?? null,
  setItem: (key,value) => flags.set(key,value),
  removeItem: key => flags.delete(key)
};
const pwa = await import('../src/pwaInstall.ts');

assert.deepEqual(pwa.getInstallSnapshot(),{installed:false,success:false});
assert.equal(await pwa.requestInstall(),'unavailable');
let calls=0;
function offer(outcome, fail=false){
  const event = Object.assign(new Event('beforeinstallprompt',{cancelable:true}), {
    prompt:async()=>{calls++;if(fail)throw new Error('not available');},
    userChoice:Promise.resolve({outcome})
  });
  browser.dispatchEvent(event);
  assert.equal(event.defaultPrevented,true);
}
offer('dismissed');
assert.equal(await pwa.requestInstall(),'dismissed');
assert.equal(await pwa.requestInstall(),'unavailable','Consumed prompts must not be reused');
assert.equal(calls,1);
assert.equal(pwa.getInstallSnapshot().success,false);
offer('accepted',true);
assert.equal(await pwa.requestInstall(),'unavailable');
offer('accepted');
assert.equal(await pwa.requestInstall(),'accepted');
assert.equal(pwa.getInstallSnapshot().success,false,'Accepting is not proof of installation');
let updates=0;
const unsubscribe=pwa.subscribeToInstall(()=>updates++);
browser.dispatchEvent(new Event('appinstalled'));
assert.deepEqual(pwa.getInstallSnapshot(),{installed:true,success:true});
assert.equal(await pwa.requestInstall(),'installed');
pwa.dismissInstallSuccess();
browser.dispatchEvent(new Event('appinstalled'));
assert.deepEqual(pwa.getInstallSnapshot(),{installed:true,success:false});
assert.equal(updates,2);
unsubscribe();

const reopened = await import('../src/pwaInstall.ts?reopened');
assert.deepEqual(reopened.getInstallSnapshot(),{installed:true,success:false});
offer('dismissed');
assert.equal(reopened.getInstallSnapshot().installed,false,'A fresh offer after uninstall restores the button');
assert.equal(await reopened.requestInstall(),'dismissed');
media.matches=true;
const standalonePwa=await import('../src/pwaInstall.ts?standalone');
assert.deepEqual(standalonePwa.getInstallSnapshot(),{installed:true,success:false});
assert.equal(await standalonePwa.requestInstall(),'installed');
console.log('PASS PWA installation: fallback, rejection, one-use prompt, cancellation, confirmation, duplicate event and standalone launch.');
