'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {runInNewContext}=require('node:vm');
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const testPage=require('../../tests/browser-page.cjs');

test('自动测试只模拟指针锁定，刷新后也不会调用系统接口',async()=>{
    let init;
    const page={addInitScript(fn){init=fn;}};
    assert.equal(await testPage({newPage:async()=>page}),page);
    for(let load=0;load<2;load++){
        class Element { requestPointerLock(){assert.fail('native lock');} }
        const document=new EventTarget(),canvas=new Element(),changes=[];
        document.exitPointerLock=()=>assert.fail('native unlock');
        document.addEventListener('pointerlockchange',()=>changes.push(document.pointerLockElement));
        runInNewContext('('+init+')()',{document,Element,Event,queueMicrotask});
        assert.equal(document.pointerLockElement,null);
        await canvas.requestPointerLock();
        document.exitPointerLock();
        await Promise.resolve();
        assert.deepEqual(changes,[canvas,null]);
    }
});

test('游戏浏览器测试统一从模拟输入页启动，禁止把指针移到左上角',()=>{
    for(const dir of [__dirname,join(__dirname,'..'),join(__dirname,'../../cpu')]){
        for(const name of readdirSync(dir).filter(name=>name.endsWith('.cjs'))){
            const src=readFileSync(join(dir,name),'utf8');
            assert.doesNotMatch(src,/\.newPage\s*\(|\.mouse\.move\(\s*[012]\s*,\s*[012]\s*\)/,name);
        }
    }
});
