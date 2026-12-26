(() => {
  "use strict";
  const $ = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const pages = all(".scene");
  const modal = $("#popup");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const pad = n => String(n).padStart(2, "0");
  const report = JSON.parse($("#weeklyData").textContent);
  const { config, days, metrics } = report;
  const max = Math.max(1,...days.map(d=>d.count));
  function escaped(s) {
    const node=document.createElement("span");
    node.textContent=s;
    return node.innerHTML;
  }
  const score = config.musicMode === "custom" ? new Audio(config.musicUrl) : window.weeklyScore;
  if(config.musicMode==="custom"){score.loop=true;score.volume=.25}
  let page = 0, toastTimer, lastScroll = 0, motion = 0;

  function notify(message) {
    const box = $("#toast");
    clearTimeout(toastTimer);
    box.textContent = message;
    box.classList.add("shown");
    toastTimer = setTimeout(() => box.classList.remove("shown"), 2100);
  }
  pages.forEach((section, i) => {
    const link = document.createElement("button");
    link.dataset.to = i;
    link.innerHTML = "<span>" + section.dataset.name + "</span>";
    link.setAttribute("aria-label", "第 " + (i + 1) + " 页，" + section.dataset.name);
    $(".rail").append(link);
    all(".rise",section).forEach((el,j) => el.style.setProperty("--delay", (0.09 + Math.min(j,5) * 0.075) + "s"));
  });
  all(".timeline li").forEach((el,i) => el.style.setProperty("--i",i));
  for (const [k,count,base] of [[".suncatch",17,56],[".fireflies",43,10]]) {
    const el = $(k);
    for(let i=0;i<count;i++) {
      const spark = document.createElement("i");
      spark.className = "speck";
      const r = 1 + (i*3.47 % 2.5);
      spark.style.cssText = "width:"+r+"px;height:"+r+"px;left:"+(i*32.67%99)+"%;top:"+
        (base+((i*37.81)%(104-base)))+"%;--wait:"+(-i*.66)+"s;--drift:"+(6+i*7.37%5)+"s";
      el.append(spark);
    }
  }

  days.forEach(({count,detail,day,label},i) => {
    const b = document.createElement("button");
    b.className = "bar";
    b.style.setProperty("--delay",(.26+i*.055)+"s");
    b.style.setProperty("--h",count ? "max(3px, calc((100% - 4.3em) * " + (count/max) + "))" : "2px");
    b.setAttribute("aria-label",detail);
    b.innerHTML = "<b>" + escaped(label) + "</b><span class='stick'></span><span>"+escaped(day)+"</span>";
    b.onclick = () => {
      all(".bar").forEach(other => other.setAttribute("aria-pressed",String(other === b)));
      $(".day-detail").textContent = detail;
    };
    $(".bars").append(b);
  });
  all(".bar")[Math.max(0,days.findIndex(d=>d.count===max))].click();

  const renderNumber = (n,decimals) => n.toLocaleString("zh-CN",{minimumFractionDigits:decimals,maximumFractionDigits:decimals});
  function count(section) {
    cancelAnimationFrame(motion);
    const numbers = all("[data-value]",section).map(el=>[el,Number(el.dataset.value),el.dataset.value.includes(".")?1:0]);
    if(!numbers.length) return;
    if(reduced.matches) {
      numbers.forEach(([el,n,d])=>el.textContent=renderNumber(n,d));
      return;
    }
    const start = performance.now() + 180;
    function frame(t) {
      const fraction = Math.max(0,Math.min(1,(t-start)/850));
      numbers.forEach(([el,n,d])=>el.textContent=renderNumber(n*(1-(1-fraction)**3),d));
      if(fraction<1) motion=requestAnimationFrame(frame);
    }
    motion=requestAnimationFrame(frame);
  }
  function show(i) {
    if(i<0 || i>=pages.length) return;
    if(modal.open) modal.close();
    page=i;
    const active=pages[i], dots=all(".rail button");
    if(document.activeElement.closest(".scene") && !active.contains(document.activeElement)) document.activeElement.blur();
    pages.forEach((section,j)=>{
      section.classList.toggle("active",i===j);
      section.inert=i!==j;
      if (i===j) dots[j].setAttribute("aria-current","page");
      else dots[j].removeAttribute("aria-current");
    });
    document.body.dataset.page=i+1;
    $("#prev").disabled=i===0;
    $("#next").disabled=i===pages.length-1;
    $("#turn").hidden=i===pages.length-1;
    $("#turn span").textContent = i===0 ? "滚动翻页" : "下一页";
    $("#pageNo").textContent=pad(i+1);
    $("#chapter").textContent=active.dataset.name;
    $("#status").textContent="第 "+(i+1)+" 页，共六页。"+active.dataset.name;
    lastScroll=performance.now();
    count(active);
    if(i===5) paintPoster();
  }
  document.addEventListener("click",event=>{
    const jump=event.target.closest("[data-to]");
    if(jump) show(Number(jump.dataset.to));
  });
  $("#prev").onclick=()=>show(page-1);
  $("#next").onclick=$("#turn").onclick=()=>show(page+1);
  document.addEventListener("keydown",event=>{
    if(modal.open || event.altKey || event.ctrlKey || event.metaKey) return;
    let i;
    if(["ArrowDown","ArrowRight","PageDown"].includes(event.key)) i=page+1;
    else if(["ArrowUp","ArrowLeft","PageUp"].includes(event.key)) i=page-1;
    else if(event.key==="Home") i=0;
    else if(event.key==="End") i=pages.length-1;
    else if(event.key===" " && !event.target.closest("button,input")) i=page+(event.shiftKey?-1:1);
    else return;
    event.preventDefault();
    if(!event.repeat) show(i);
  });
  let wheelSum=0, wheelTime=0;
  window.addEventListener("wheel",event=>{
    if(event.ctrlKey || modal.open || Math.abs(event.deltaX)>Math.abs(event.deltaY)) return;
    const now=performance.now();
    if(now-wheelTime>155 || Math.sign(event.deltaY)!==Math.sign(wheelSum)) wheelSum=0;
    wheelTime=now;
    if(now-lastScroll<650) return;
    wheelSum+=event.deltaY*(event.deltaMode===0?1:32);
    if(Math.abs(wheelSum)>36){show(page+Math.sign(wheelSum));wheelSum=0}
  },{passive:true});
  let touch;
  window.addEventListener("touchstart",e=>{
    touch=(!modal.open && e.touches.length===1 && window.visualViewport?.scale<=1.05) ? e.touches[0] : null;
  },{passive:true});
  window.addEventListener("touchend",e=>{
    if(!touch || modal.open) return;
    const dy=touch.clientY-e.changedTouches[0].clientY;
    if(Math.abs(dy)>44 && Math.abs(dy)>Math.abs(touch.clientX-e.changedTouches[0].clientX)) show(page+Math.sign(dy));
    touch=null;
  },{passive:true});

  const sound=$("#sound"), full=$("#full");
  function label(button,text) {
    button.setAttribute("aria-label",text);
    button.title=text;
  }
  async function music(on) {
    sound.setAttribute("aria-pressed",on);
    label(sound,on?"暂停背景音乐":"播放背景音乐");
    try {await (on ? score.play() : score.pause())}
    catch {
      sound.setAttribute("aria-pressed",false);
      label(sound,"播放背景音乐");
      notify("当前浏览器无法播放配乐");
    }
  }
  let resume=false;
  sound.onclick=()=>music(sound.getAttribute("aria-pressed")!=="true");
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden) {
      resume=sound.getAttribute("aria-pressed")==="true";
      if(resume) music(false);
    } else if(resume) {
      resume=false;
      music(true);
    }
  });
  if(!document.fullscreenEnabled) full.hidden=true;
  full.onclick=async()=>{
    try {
      if(document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {notify("浏览器暂不支持全屏")}
  };
  document.addEventListener("fullscreenchange",()=>{
    const active=!!document.fullscreenElement;
    $("use",full).setAttribute("href",active?"#shrink":"#expand");
    label(full,active?"退出全屏":"进入全屏");
  });

  function dialog(title,content,expanded=false) {
    modal.classList.toggle("preview",expanded);
    $("#modalBody").innerHTML='<h3 id="modalHeading"'+(expanded?" hidden":"")+'>'+title+'</h3>'+content;
    modal.showModal();
  }
  $(".dismiss").onclick=()=>modal.close();
  modal.onclick=e=>{
    if(e.target.closest("[data-close]")) modal.close();
    if(e.target!==modal) return;
    const pos=modal.getBoundingClientRect();
    if(e.clientX<pos.left || e.clientX>pos.right || e.clientY<pos.top || e.clientY>pos.bottom) modal.close();
  };
  $("#toc").onclick=()=>dialog("周记目录 · 第 "+report.number+" 期",
    '<div class="chapters">'+pages.map((s,i)=>'<button data-to="'+i+'"'+(i===page?' aria-current="page"':'')+'><span>'+pad(i+1)+'</span>'+escaped(s.dataset.name)+
    '<svg class="icon"><use href="#chevron"/></svg></button>').join("")+'</div><small>'+escaped(report.date)+'</small>');
  $("#definitions").onclick=()=>dialog("本周数据怎么算",
    '<p>按北京时间周一零时到下一周一零时统计。学习日来自可追溯的答题、闯关、答疑、阅读或前台活跃记录。早期阅读进度只保留最后活动时间，天数可能偏少。</p>'+
    '<p>活跃时长从计时功能启用后开始记录，只计入学习页面上的前台交互，连续 90 秒无操作暂停。网络中断可能导致时长偏少。</p>'+
    '<p>首答正确率按本周每道题首次可判分作答计算。闯关按通过的不同关卡计数。真题交卷按有答题记录的提交批次计数。AI 答疑按留存的回答记录统计。</p>'+
    '<p>重做答对按同一题本周最后一次判分结果计算。同行统计仅包含允许被发现的同考区答题者，未选考区时按全站统计。</p>');
  const review = report.review;
  if($("#explain")) $("#explain").onclick = () => {
    const d = review.detail;
    dialog(d?.analysis?"题目解析":"重做记录",
      (d ? '<p>'+escaped(d.stem)+'</p>'+d.options.map(o=>'<p class="option">'+escaped(o.key)+'　'+escaped(o.text)+(o.correct?" ✓":"")+'</p>').join("") : "")+
      (d?.analysis?'<p>'+escaped(d.analysis)+'</p>':"")+
      review.history.map(x=>'<p class="option">'+x.at+'　'+(x.correct?"答对":"答错")+'</p>').join("")+
      (d?.link ? '<a class="button" id="quizLink">打开闯关复盘</a>' : '<button class="button" data-close>回到周记</button>'));
    if(d?.link && d.link.startsWith("/learn/")) $("#quizLink").href=d.link;
  };

  const canvas=$("#poster"), ctx=canvas.getContext("2d");
  const options=all(".save-options input");
  const posterReady=Promise.all([$("#postArt").decode(),$("#qr").decode(),document.fonts.load('116px Brush',"向光而行"),document.fonts.load("500 30px DM","123")]);
  function print(text,font,x,y,color="#193f51",align="left"){
    ctx.font=font;
    ctx.fillStyle=color;
    ctx.textAlign=align;
    ctx.fillText(text,x,y, y===925 ? 615 : y===1452 ? 740 : y===0 ? 620 : y===1093 || y===1257 || y===1174 ? 460 : 970);
  }
  async function paintPoster(){
    await posterReady;
    ctx.fillStyle="#fffdf5";ctx.fillRect(0,0,1080,1620);
    const cover=$("#postArt");
    const width=Math.min(cover.naturalWidth,cover.naturalHeight*1080/821);
    const height=width*821/1080;
    ctx.drawImage(cover,(cover.naturalWidth-width)*.57,(cover.naturalHeight-height)/2,width,height,0,0,1080,821);
    const shade=ctx.createLinearGradient(0,0,790,0);
    shade.addColorStop(0,"#00376d4b");shade.addColorStop(1,"#00376d00");
    ctx.fillStyle=shade;ctx.fillRect(0,0,1080,821);
    print("Vibe Learning    /    学习周报","500 32px DM, sans-serif",65,82,"white");
    print("VOL. "+report.volume,"500 29px DM",1010,82,"white","right");
    ctx.save();ctx.translate(56,307);ctx.rotate(-.07);
    print(config.title,config.title==="向光而行"?"142px Brush":"116px KaiTi,serif",0,0,"white");
    ctx.strokeStyle="#ffe08b";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(38,40);ctx.quadraticCurveTo(322,3,510,37);ctx.stroke();ctx.restore();
    print(report.date,"500 32px DM",75,405,"white");
    print(report.nickname+"的第 "+report.number+" 期周记","600 49px DM, sans-serif",64,925);
    print("一起走过 "+report.age+" 天","400 32px DM, sans-serif",1016,921,"#4e7778","right");
    const selected=metrics.filter((_,i)=>options[i].checked);
    const rows=Math.ceil(selected.length/2);
    if(!rows) {
      print(config.title,"500 43px DM, sans-serif",540,1140,"#157875","center");
      print("又和你一起走过了一周。","400 35px sans-serif",540,1220,"#517272","center");
    }
    selected.forEach(([key,value],i)=>{
      const x=selected.length%2 && i===selected.length-1 ? 540 : 280+(i%2)*520;
      const y=(rows===1?1100:1019)+Math.floor(i/2)*164;
      print(key,"400 32px sans-serif",x,y,"#507577","center");
      print(value,"500 56px DM, sans-serif",x,y+74,"#087775","center");
    });
    ctx.fillStyle="#ccdbd6";ctx.fillRect(64,1327,952,2);
    print(config.closing,"500 39px sans-serif",64,1452);
    print(report.preview ? "Vibe Learning  ·  模拟预览" : "Vibe Learning  ·  学习周报","500 29px DM, sans-serif",64,1530,"#597478");
    ctx.drawImage($("#qr"),811,1367,218,218);
  }
  options.forEach(input=>input.onchange=paintPoster);
  function posterImg(){return '<img src="'+canvas.toDataURL("image/png")+'" alt="我的学习周报">'}
  async function savePoster(){
    await paintPoster();
    const a=document.createElement("a");
    a.href=canvas.toDataURL("image/png");
    a.download="Vibe周记-"+report.week+".png";
    document.body.append(a);a.click();a.remove();
    notify("已生成海报，可在下载记录中查看");
  }
  $("#savePoster").onclick=savePoster;
  $("#zoom").onclick=async()=>{await paintPoster();dialog("周报海报",posterImg(),true)};
  let shared=false, sending=false;
  $("#sharePoster").onclick=async()=>{
    if(report.preview || sending) return;
    if(shared) {notify("本次已分享，可在搭子圈查看");return}
    const fields = options.flatMap((opt,i)=>opt.checked?[i]:[]);
    dialog("分享到搭子圈",
      '<p><b>'+escaped(config.title)+'</b> · '+escaped(report.date)+'</p>'+
      '<p>'+fields.map(i=>metrics[i].map(escaped).join("　")).join("<br>")+'</p>'+
      '<textarea aria-label="动态内容" id="postText" maxlength="160" placeholder="写一句自己的感受">又和大家一起走过了一周，下周见！</textarea>'+
      '<small>确认后将公开发布周报封面、标题、日期、上方勾选的数据和配文。其他人看不到你的完整周报和错题。</small>'+
      '<p id="postError" role="alert"></p><button class="button" id="post">确认发布</button>');
    const post=$("#post"), error=$("#postError");
    post.onclick=async()=>{
      if(sending) return;
      sending=true;
      post.disabled=true;
      post.textContent="发布中…";
      try {
        const response=await fetch("/api/buddy-posts",{
          method:"POST", headers:{"Content-Type":"application/json"},
          body:JSON.stringify({content:$("#postText").value.trim(),share:{type:"weekly_report_card",week:report.week,fields}})
        });
        const data=await response.json();
        if(!response.ok || !data.ok) throw new Error(data.error?.message || "发布失败，请稍后再试");
        shared=true;
        if(post.isConnected)modal.close();
        notify("已分享到搭子圈");
      }catch(err){
        error.textContent=err.message || "请检查网络后重试";
      }finally{
        sending=false;
        post.disabled=false;
        post.textContent="确认发布";
      }
    };
  };
  show(0);
  lastScroll=-1000;
})();
