'use strict';

// Never request native pointer lock from an automated game, even in headless
// mode. Install before navigation so reloads and LAN reconnects stay isolated.
module.exports=async function testPage(browser,options){
    const page=await browser.newPage(options);
    await page.addInitScript(()=>{
        let target=null;
        function setTarget(element){
            target=element;
            queueMicrotask(()=>document.dispatchEvent(new Event('pointerlockchange')));
        }
        Element.prototype.requestPointerLock=async function(){setTarget(this);};
        Object.defineProperty(document,'pointerLockElement',{get:()=>target});
        document.exitPointerLock=()=>{if(target)setTarget(null);};
    });
    return page;
};
