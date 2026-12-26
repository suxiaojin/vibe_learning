import type { WeeklyView } from "./weekly-view";

const e = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const num = (n: number, tag = "em") => '<'+tag+' data-value="'+n+'">'+n.toLocaleString("zh-CN")+'</'+tag+'>';
const icon = (id: string) => '<svg class="icon"><use href="#'+id+'"/></svg>';

// A dedicated full-screen document keeps the journal styles separate from the student and admin shells.
export function weeklyDocument(v: WeeklyView) {
  const { config:c, review:r, peers:p } = v;
  const back = v.preview ? "/sxjvbcontrol/weekly-reports/" + v.week : "/weekly-reports";
  const clientData = JSON.stringify(v).replaceAll("<","\\u003c").replaceAll(">","\\u003e").replaceAll("&","\\u0026");
  return new Response(`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#0557a8">
  <title>${e(c.title)} · 第 ${v.number} 期学习周报</title>
  <meta name="robots" content="noindex,nofollow">
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="/weekly/fonts.css">
  <link rel="stylesheet" href="/weekly/style.css">
  <link rel="stylesheet" href="/weekly/responsive.css">
  <link rel="stylesheet" href="/weekly/live.css">
</head>
<body data-page="1">
  <svg class="icons" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <symbol id="book" viewBox="0 0 42 36">
      <path d="M1 6q10 .3 18 9.5V33Q12 25 1 24.5Z" fill="currentColor" opacity=".8"/>
      <path d="M6 1q8.5 1 13 9.5V13Q14 7 6 5Z" fill="currentColor"/>
      <path d="M22 14.5Q29 5 41 2L38 23Q29 24 22 33Z" fill="currentColor"/>
      <path d="M21 5q0-2 2-2t2 2q0 2-2 2t-2-2" fill="currentColor"/>
    </symbol>
    <symbol id="music" viewBox="0 0 24 24"><path d="M9 17V5l11-2v12M9 9l11-2"/><ellipse cx="5.8" cy="17.8" rx="3.1" ry="2.5"/><ellipse cx="16.9" cy="15.6" rx="3.1" ry="2.5"/></symbol>
    <symbol id="expand" viewBox="0 0 24 24"><path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/></symbol>
    <symbol id="shrink" viewBox="0 0 24 24"><path d="M9 4v5H4m11-5v5h5M4 15h5v5m6 0v-5h5"/></symbol>
    <symbol id="arrow" viewBox="0 0 24 24"><path d="M12 3v17m-7-7 7 7 7-7"/></symbol>
    <symbol id="chevron" viewBox="0 0 24 24"><path d="m5 9 7 7 7-7"/></symbol>
    <symbol id="save" viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></symbol>
    <symbol id="close" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></symbol>
    <symbol id="redo" viewBox="0 0 24 24"><path d="M3 4v6h6M3.3 10a9 9 0 1 1 1.2 7"/></symbol>
    <symbol id="share" viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><circle cx="5" cy="12" r="3"/><path d="m8 10.5 7-4M8 13.5l7 4"/></symbol>
    <symbol id="sun" viewBox="0 0 32 32"><path d="M2 23h28M6 27h20M16 4v5M6 8l3 4m17-4-3 4M2 16l4 1m24-1-4 1M8 22a8 8 0 1 1 16 0"/></symbol>
    <symbol id="star" viewBox="0 0 24 24"><path d="M12 0C11 9 10 11 0 12c10 1 11 3 12 12 1-9 2-11 12-12C14 11 13 9 12 0Z" fill="currentColor" stroke="none"/></symbol>
    <symbol id="right" viewBox="0 0 24 24"><path d="m5 13 4 4L20 6"/></symbol>
    <symbol id="exit" viewBox="0 0 24 24"><path d="M7 7l10 10M7 17 17 7"/></symbol>
  </svg>

  <header class="mast">
    <a class="brand" href="${back}" aria-label="${v.preview ? "回到周报编辑" : "回到周报列表"}"><svg aria-hidden="true" class="icon back"><use href="#chevron"/></svg><svg aria-hidden="true"><use href="#book"/></svg><strong>Vibe Learning</strong><i></i><span>${v.preview?"模拟预览":"学习周报"}</span></a>
    <div class="tools">
      <button class="circle" id="sound" ${c.musicMode==="silent" ? "hidden" : ""} aria-label="播放背景音乐" aria-pressed="false" title="播放背景音乐">
        <svg class="icon"><use href="#music"/></svg><span class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      </button>
      <button class="circle" id="full" aria-label="进入全屏" title="进入全屏"><svg class="icon"><use href="#expand"/></svg></button>
    </div>
  </header>

  <main id="journal" aria-label="学习周报，第 ${v.number} 期">
    <section class="scene cover active" data-name="${e(c.title)}" aria-labelledby="coverTitle">
      <picture class="scenery"><source media="(max-aspect-ratio: 9/10)" srcset="${c.mobile}"><img src="${c.morning}" id="morning" alt="" fetchpriority="high"></picture>
      <div class="veil"></div>
      <div class="suncatch" aria-hidden="true"></div>
      <div class="intro">
        <p class="issue rise"><span>VOL. ${v.volume}</span><i></i><time>${v.date}</time></p>
        <div class="title-wrap rise" style="--scale:${Math.min(1, 4/[...c.title].length)}">
          <h1 class="${c.title === "向光而行" ? "" : "custom"}" id="coverTitle" aria-label="${e(c.title)}">${[...c.title].map(char=>"<span>"+e(char)+"</span>").join("")}</h1>
          <svg class="swash" viewBox="0 0 465 50" fill="none" aria-hidden="true">
            <path d="M6 42Q174 7 352 11Q430 12 456 23M69 36Q252 6 384 17" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
            <path d="M9 39Q211 -1 372 10L352 11Q425 14 460 24Q327 -2 9 45L33 39Z" fill="currentColor"/>
          </svg>
          <svg class="sunrays" viewBox="0 0 64 66" aria-hidden="true">
            <path d="M9 35Q10 10 18 2Q18 19 9 35ZM20 42Q31 20 49 13Q39 29 20 42ZM26 54Q46 42 61 46Q48 53 26 54Z" fill="currentColor"/>
          </svg>
        </div>
        <p class="salute rise">${e(v.nickname)}，我们一起走过了 <span style="white-space:nowrap"><b>${v.age}</b> 天。</span><br>${e(v.opening)}</p>
        <div class="rise"><button type="button" class="open button" data-to="1">翻开周记<svg class="icon"><use href="#arrow"/></svg></button></div>
      </div>
    </section>

    <section class="scene hours" data-name="学习时光" aria-labelledby="timeTitle" inert>
      <img class="scenery" src="${c.desk}" alt="">
      <div class="veil"></div>
      <div class="inner">
        <div class="page-copy">
          <p class="eyebrow rise">学习时光<i></i>TIME</p>
          <h2 class="rise" id="timeTitle">时间记得你的努力</h2>
          <p class="line rise">这一周，${v.active ? "有 <b>"+v.active+" 天</b> 留下了学习记录。" : "暂时没有学习记录。"}${v.timed?"累计活跃学习":""}</p>
          ${!v.timed && !v.attempts ? '<p class="line rise">翻到这里，我们已经相遇了</p><p class="big rise">'+num(v.age)+' 天</p><p class="line rise">书桌还在，随时都可以回来。</p>' : ''}
          <div ${v.timed || v.attempts ? "" : "hidden"}>
          <p class="big rise">${num(v.firstValue)} ${v.firstUnit} ${v.minutes !== null ? num(v.minutes)+" 分钟" : ""}</p>
          <p class="change rise">${v.timeHint}</p>
          <figure class="week rise">
            <figcaption><span>${v.timed?"每日活跃时长":"每日答题次数"}</span><span>单位 · ${v.timed?"分钟":"次"}</span></figcaption>
            <div class="bars" aria-label="点击日期查看当天学习记录"></div>
            <p class="day-detail" aria-live="polite"></p>
          </figure>
          </div>
        </div>
      </div>
    </section>

    <section class="scene work" data-name="学习收获" aria-labelledby="workTitle" inert>
      <div class="inner">
        <div class="page-copy">
          <p class="eyebrow rise">学习收获<i></i>PROGRESS</p>
          <h2 id="workTitle" class="rise">${v.attempts ? "每一道题，都算数" : "留一页，给下一次出发"}</h2>
          ${!v.attempts ? '<p class="quiet rise">'+(v.stats[4].value ? "这周的 AI 答疑留下了 "+v.stats[4].value+" 条回答。下一次，试试用一道题检验自己的理解。" : "这一周没有新的答题记录。上一次学到的地方，依然在等你。")+'</p>' : ''}
          <div ${v.attempts ? "" : "hidden"}>
          <div class="total rise"><p class="big">答题 ${num(v.attempts)} 次</p><p class="change">${v.attemptsChange}</p></div>
          <dl class="stats rise">
            ${v.stats.map(stat => '<div><dt>'+stat.title+'</dt><dd>'+(stat.value===null?'—':num(stat.value,"strong")+stat.unit)+'</dd><dd>'+stat.comparison+'</dd></div>').join("")}
          </dl>
          </div>
          <button class="moment rise" id="definitions" type="button" aria-label="查看数据统计说明">
            <svg class="icon"><use href="#star"/></svg>
            <span><time>${v.milestone?.time ?? "截至本周日"}</time>
              <span>${v.milestone ? "你在这里完成了第 <b>"+v.milestone.count.toLocaleString("zh-CN")+"</b> 次答题。" : "累计答题 <b>"+v.totalAttempts.toLocaleString("zh-CN")+"</b> 次。"}<small>统计说明 ›</small></span></span>
          </button>
        </div>
        <img class="still" src="${c.papers}" alt="">
      </div>
    </section>

    <section class="scene retry" data-name="错题回放" aria-labelledby="retryTitle" inert>
      <img class="scenery" src="${c.evening}" alt="">
      <div class="veil"></div>
      <div class="inner">
        <div class="page-copy">
          <p class="eyebrow rise">错题回放<i></i>REVIEW</p>
          <h2 class="rise" id="retryTitle">曾经难倒你的题</h2>
          ${r.retried ? '<p class="line rise">重新挑战了 <b>'+r.retried+' 道</b> 错题。</p>'+(r.corrected ? '<p class="big rise">其中 '+num(r.corrected)+' 道</p>' : '')+'<p class="answer-line rise">'+r.retryMessage+'</p>' :
            '<p class="line rise">这周没有重做错题的记录。<br>下次遇到难题，给自己再试一次的机会。</p>'}
        </div>
        <article class="note rise">
          <div class="tape"></div>
          <div class="note-top"><span>${e(r.title)}</span><span>${r.sample?"答题轨迹":"复习小记"}</span></div>
          <h3>${r.sample ? e(r.detail?.stem || r.note) : "拿出一道以前做错的题，先遮住答案。你还记得第一步怎么做吗？"}</h3>
          ${r.detail ? '<div class="choices">'+r.detail.options.map(o=>'<span class="'+(o.correct?'correct':'')+'">'+e(o.key)+'<i>'+e(o.text)+'</i>'+(o.correct?icon("right"):"")+'</span>').join("")+'</div>' : ""}
          ${r.sample ? '<ol class="timeline" style="grid-template-columns:repeat('+r.history.length+',1fr)" aria-label="这道题的历史记录">'+
            r.history.map(item=>'<li class="'+(item.correct?'yes':'no')+'">'+icon(item.correct?"right":"exit")+item.at.slice(0,5)+'<span>'+item.at.slice(-5)+' · '+(item.correct?"答对":"答错")+'</span></li>').join("")+'</ol>' : ""}
          ${r.sample ? '<button class="text-btn" id="explain">'+(r.detail?.analysis?"查看题目解析":"查看重做记录")+icon("chevron")+'</button>' : ""}
        </article>
      </div>
    </section>

    <section class="scene night" data-name="同行的人" aria-labelledby="nightTitle" inert>
      <img class="scenery" src="${c.night}" alt="">
      <div class="veil"></div>
      <div class="fireflies" aria-hidden="true"></div>
      <div class="inner">
        <div class="page-copy">
          <p class="eyebrow rise">同行的人<i></i>TOGETHER</p>
          <h2 class="rise" id="nightTitle">万家灯火，有你一盏</h2>
          <p class="line rise">这一周，${e(p.regionName || "平台")}${p.active?"还有":"暂无其他同学的公开答题记录。"}</p>
          ${p.active ? '<p class="big rise">'+num(p.active)+' 位同学</p><p class="line rise">在这里练习答题。</p>' :
            '<p class="line rise">愿你按自己的节奏，一步步往前走。</p>'}
          <div class="companions rise">
            ${p.sameTopic ? '<p><b>'+p.sameTopic+' 人</b> 和你练过同一个知识点</p>' : ""}
            ${p.samePaper ? '<p><b>'+p.samePaper+' 人</b> 和你做过同一套真题</p>' : ""}
            ${p.following ? '<p><b>'+p.following+' 位</b> 你关注的搭子也在练习</p>' : ""}
          </div>
        </div>
      </div>
    </section>

    <section class="scene end" data-name="本周留影" aria-labelledby="endTitle" inert>
      <div class="inner">
        <div class="page-copy">
          <p class="eyebrow rise">本周留影<i></i>KEEPSAKE</p>
          <h2 class="rise" id="endTitle">收藏这一周的自己</h2>
          <p class="signoff rise">${e(v.nickname)}，<br>${v.signoff}</p>
          <p class="signoff rise">${e(c.closing)}</p>
          <div class="save-options rise" role="group" aria-label="选择海报展示内容">
            <p>海报和动态展示</p>
            ${v.metrics.map(([key],i)=>'<label><input type="checkbox" checked value="'+i+'">'+e(key)+'</label>').join("")}
          </div>
          <div class="end-actions rise">
            <button type="button" class="button" id="savePoster"><svg class="icon"><use href="#save"/></svg>保存海报</button>
            <button type="button" class="button ghost" id="sharePoster" ${v.preview?"disabled":""}><svg class="icon"><use href="#share"/></svg>分享动态</button>
          </div>
          <button type="button" class="text-btn replay rise" data-to="0"><svg class="icon"><use href="#redo"/></svg>再看一次</button>
        </div>
        <button class="poster rise" id="zoom" aria-label="放大海报"><canvas width="1080" height="1620" id="poster" role="img" aria-label="个人学习周报海报"></canvas><span><svg class="icon"><use href="#expand"/></svg></span></button>
      </div>
      <img hidden id="postArt" src="${c.poster}" alt=""><img hidden id="qr" src="/weekly/assets/site.png" alt="">
    </section>
  </main>

  <nav class="rail" aria-label="周记目录"></nav>
  <footer>
    <button type="button" class="folio" id="toc" aria-label="打开周记目录"><b id="pageNo">01</b><i>/</i>06<span></span><strong id="chapter">${e(c.title)}</strong></button>
    <button class="turn" id="turn"><svg class="icon"><use href="#chevron"/></svg><span>滚动翻页</span></button>
    <div class="steps">
      <button class="circle" id="prev" aria-label="上一页"><svg class="icon"><use href="#chevron"/></svg></button>
      <button class="circle" id="next" aria-label="下一页"><svg class="icon"><use href="#chevron"/></svg></button>
    </div>
  </footer>

  <dialog id="popup" aria-labelledby="modalHeading">
    <button class="circle dismiss" aria-label="关闭"><svg class="icon"><use href="#close"/></svg></button>
    <div id="modalBody"></div>
  </dialog>
  <div id="status" role="status" aria-live="polite"></div>
  <div id="toast" role="status"></div>
  <script type="application/json" id="weeklyData">${clientData}</script>
  <script src="/weekly/score.js"></script>
  <script src="/weekly/report.js"></script>
</body>
</html>`, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
    }
  });
}
