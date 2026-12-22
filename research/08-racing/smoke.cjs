// Optional Playwright check. Use a local Chromium or the Linux serverless binary.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const root=pathToFileURL(path.resolve(__dirname,'..')+path.sep);
async function test(){
 const binary=process.env.CHROMIUM_PATH;
 const serverless=binary?null:(await import(pathToFileURL(require.resolve('@sparticuz/chromium')).href)).default;
 const browser=await chromium.launch(binary?{executablePath:binary}:{args:serverless.args,executablePath:await serverless.executablePath()});
 try{
  for(const width of [1280,320,390]){
   const p=await browser.newPage({viewport:{width,height:840},hasTouch:true,isMobile:width<700});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   const size=()=>p.evaluate(()=>document.body.scrollWidth<=innerWidth);
   await p.goto(new URL('08-racing/CINDER-08-racing.html',root).href);
   assert(await size());
   assert.equal(await p.locator('#car option').count(),3);
   await p.click('#play');
   await p.waitForFunction(()=>document.querySelector('#sample').textContent.startsWith('Launch in'));
   assert.equal(await p.locator('#stats b').count(),0);
   await p.waitForFunction(()=>document.querySelector('#read').textContent.includes('Speed'));
   assert.equal(await p.locator('#stats b').count(),0);
   await p.locator('#stats b').first().waitFor({timeout:25000});
   await p.click('#pin');
   await p.locator('[data-group="Drivetrain & chassis"] summary').click();
   await p.selectOption('#differential','drivetrain_clutch_type_lsd');
   assert.equal(await p.locator('#stats b').count(),0);
   await p.selectOption('#car','bmw_335i_e92_2007');
   await p.locator('[data-group="Induction & boost"] summary').click();
   const induction=p.locator('#induction');
   assert.equal(await induction.inputValue(),'');
   await induction.selectOption({index:1});
   assert.notEqual(await induction.inputValue(),'');
   await p.click('#shuffle');
   assert(await size());
   assert.deepEqual(errors,[]);
   console.log('PASS browser',width);
  }
 }finally{await browser.close()}
}
test().catch(error=>{console.error(error);process.exitCode=1});
