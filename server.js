const express=require('express'),puppeteer=require('puppeteer'),path=require('path'),fs=require('fs'),app=express(),PORT=3005;
const findChrome=()=>{const roots=[path.join(__dirname,'.cache','puppeteer','chrome'),'/opt/render/.cache/puppeteer/chrome','/opt/render/project/.render/puppeteer/chrome'];const walk=(dir)=>{if(!fs.existsSync(dir))return null;for(const e of fs.readdirSync(dir,{withFileTypes:true})){const full=path.join(dir,e.name);if(e.isDirectory()){const hit=walk(full);if(hit)return hit;}else if(e.name==='chrome'||e.name==='headless-shell')return full;}return null;};for(const r of roots){const hit=walk(r);if(hit)return hit;}return null;};const RENDER_CHROME=findChrome();
app.use(express.static(path.join(__dirname,'public')));
const safeEval=(page,fn,...args)=>page.evaluate(fn,...args).catch(()=>null);
app.use((req,res,next)=>{res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type');if(req.method==='OPTIONS')return res.sendStatus(204);next();});
app.get('/api/lookup',async(req,res)=>{
  const number=(req.query.number||'').trim();
  if(!number)return res.status(400).json({success:false,message:'Number enter karna zaroori hai.'});
  let browser;
  try{
    const launchOpts={headless:'new',ignoreHTTPSErrors:true,args:['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--disable-blink-features=AutomationControlled']};
    if(fs.existsSync(RENDER_CHROME))launchOpts.executablePath=RENDER_CHROME;
    browser=await puppeteer.launch(launchOpts);
    const page=await browser.newPage();
    await page.setViewport({width:1366,height:900});
    await page.goto('https://proxyearth.site/',{waitUntil:'domcontentloaded',timeout:45000}).catch(()=>{});
    await new Promise(r=>setTimeout(r,2500));
    await page.waitForSelector('input',{timeout:15000});
    const inputs=await page.$$('input');
    await inputs[0].click({clickCount:3});
    await page.keyboard.press('Backspace');
    await inputs[0].type(number,{delay:65});
    await new Promise(r=>setTimeout(r,800));
    let clicked=false;
    const cands=await page.$$('button,input[type="submit"],a,div,span');
    for(const el of cands){
      const box=await el.evaluate(n=>{const txt=(n.innerText||n.value||'').replace(/\s+/g,' ').trim();const r=n.getBoundingClientRect();return{txt,ok:r.width>50&&r.height>18&&r.width<1200&&r.height<200};}).catch(()=>null);
      if(box&&box.ok&&/track location/i.test(box.txt)){
        await el.evaluate(n=>n.scrollIntoView({block:'center'})).catch(()=>{});
        await new Promise(r=>setTimeout(r,400));
        const r2=await el.evaluate(n=>n.getBoundingClientRect()).catch(()=>null);
        if(r2){await page.mouse.click(r2.left+r2.width/2,r2.top+r2.height/2).catch(()=>{});clicked=true;console.log('CLICKED:',box.txt);break;}
      }
    }
    if(!clicked){await page.keyboard.press('Enter');console.log('ENTER');}
    for(let i=0;i<45;i++){
      await new Promise(r=>setTimeout(r,1000));
      const st=await safeEval(page,()=>{const t=document.body?document.body.innerText:'';const loading=/tracking\.|connecting to secure server/i.test(t);const hasData=/father name|phone number|other number|information found|address/i.test(t);return{loading,hasData};});
      if(st&&st.hasData&&!st.loading)break;
    }
    await new Promise(r=>setTimeout(r,1500));
    let rows=[];
    for(let attempt=0;attempt<4;attempt++){
      const got=await safeEval(page,()=>{
        const out=[],seen=new Set(),allowed=['name','father name','address','other number','phone number','mobile number'],junk=/leaflet|openstreetmap|zoom in|zoom out|source|query:|view in google maps|info & faq|disclaimer|telegram|google play|incoming message|tracking\.|connecting to secure|congratulations|lucky visitor|learn more|win/i;
        const add=(k,v)=>{const l=(k||'').replace(/\s+/g,' ').trim(),val=(v||'').replace(/\s+/g,' ').trim();if(!l||!val||l.toLowerCase()===val.toLowerCase()||junk.test(l)||junk.test(val))return;const low=l.toLowerCase();if(!allowed.some(a=>low===a||low.includes(a)))return;const key=low+':'+val.toLowerCase();if(!seen.has(key)){seen.add(key);out.push({label:l,value:val});}};
        document.querySelectorAll('table tr').forEach(tr=>{if(tr.closest('.leaflet-container'))return;const c=Array.from(tr.querySelectorAll('th,td')).map(x=>(x.innerText||'').replace(/\s+/g,' ').trim()).filter(Boolean);if(c.length>=2)add(c[0],c[c.length-1]);});
        if(!out.length){const lines=(document.body.innerText||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);for(let i=0;i<lines.length-1;i++){if(allowed.some(a=>lines[i].toLowerCase()===a))add(lines[i],lines[i+1]);}}
        return out;
      });
      if(Array.isArray(got)&&got.length){rows=got;break;}
      await new Promise(r=>setTimeout(r,1000));
    }
    console.log('ROWS_COUNT:',rows.length);
    res.json({success:true,rows});
  }catch(err){
    console.error('ERR:',err.message);
    res.status(500).json({success:false,message:'Fetch fail: '+err.message});
  }finally{
    if(browser)await browser.close().catch(()=>{});
  }
});
app.get('/',(req,res)=>res.send('Server is live!'));
app.listen(PORT,'0.0.0.0',()=>console.log('PHONE_READY_SERVER: http://0.0.0.0:'+PORT));