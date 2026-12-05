// Source links are attribution/provenance only; all portraits load locally.
const references = {
  "curry": {
    "url": "https://www.nba.com/warriors/gallery/2015-media-day-portraits",
    "label": "人像底稿：2015 媒体日，Noah Graham 摄；短卷渐层、发际线与浅胡茬"
  },
  "klay": {
    "url": "https://www.nba.com/warriors/gallery/2015-media-day-portraits",
    "label": "人像底稿：2015 媒体日（相邻赛季），Noah Graham 摄"
  },
  "allen": {
    "url": "https://commons.wikimedia.org/wiki/File:RayAllen20.jpg",
    "label": "转绘参考：Keith Allison 摄，2008 年 1 月 13 日 · 波士顿凯尔特人（头像球衣按游戏的超音速赛季绘制）",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0/",
    "licenseLabel": "CC BY-SA 2.0",
    "treatment": "依据照片转绘，球衣按游戏赛季绘制"
  },
  "miller": {
    "url": "https://www.nba.com/pacers/reggie-recalls-his-eight-points-nine-seconds",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "bird": {
    "url": "https://www.hudl.com/profile/754184",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "dirk": {
    "url": "https://www.deseret.com/2011/5/31/20195364/nba-finals-lebron-james-scores-24-heat-take-game-1-over-dallas/",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "lillard": {
    "url": "https://commons.wikimedia.org/wiki/File:Damian_Lillard0_(cropped).jpg",
    "label": "转绘参考：Frenchieinportland 摄、Eurofan88 裁切，2018 年 3 月 1 日 · 波特兰开拓者",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
    "licenseLabel": "CC BY-SA 4.0",
    "treatment": "依据照片转绘，球衣按游戏赛季绘制"
  },
  "jordan": {
    "url": "https://www.sportskeeda.com/basketball/news-everybody-else-honda-civic-gilbert-arenas-claims-bugatti-michael-jordan-elite-athlete-era",
    "label": "人像底稿：公牛 1998 总决赛近照"
  },
  "kobe": {
    "url": "https://www.nba.com/news/history-top-moments-kobe-bryant-81-points-2006",
    "label": "人像底稿：NBA 档案：2006 年 81 分一战"
  },
  "lebron": {
    "url": "https://commons.wikimedia.org/wiki/File:LeBron_James_Dec_2012_3.jpg",
    "label": "转绘参考：scott mecum 摄，2012 年 12 月 20 日 · 迈阿密热火（头像球衣按游戏的热火白色 6 号赛季绘制）",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0/",
    "licenseLabel": "CC BY 2.0",
    "treatment": "依据照片转绘，球衣按游戏赛季绘制"
  },
  "peja": {
    "url": "https://www.nba.com/kings/blog/stojakovic-career-retrospective",
    "label": "人像底稿：国王时期棚拍；具体日期未标注"
  },
  "hornacek": {
    "url": "https://thejnotes.com/irony-behind-1-jazz-trade-being-named-among-best-midseason-acquisitions-ever",
    "label": "人像底稿：Brian Bahr / Getty 爵士时期档案照；具体日期未标注"
  },
  "ellis": {
    "url": "https://www.basketballnetwork.net/old-school/first-nba-player-to-break-the-magic-barrier-of-1000-threes-in-a-career",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "hodges": {
    "url": "https://www.foxnews.com/sports/bulls-craig-hodges-michael-jordan-the-last-dance-issue",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "price": {
    "url": "https://x.com/Mark25Price",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "rice": {
    "url": "https://photostore.nba.com/featured/glen-rice-nathaniel-s-butler.html",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "legler": {
    "url": "https://www.ebay.com/p/16056526139",
    "label": "人像底稿：相邻赛季球员卡照片；参照赛事档案定位 1996 造型"
  },
  "kerr": {
    "url": "https://tn.com.ar/deportes/polideportivo/2020/05/19/la-tragica-historia-familiar-de-steve-kerr-el-heroe-inesperado-en-el-final-de-the-last-dance/",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "lenard": {
    "url": "https://www.nba.com/player/702",
    "label": "人像底稿：NBA 官方本人档案；与掘金 2003–04 球衣档案一起参照"
  },
  "richardson": {
    "url": "https://commons.wikimedia.org/wiki/File:Quentin_Richardson.jpg",
    "label": "转绘参考：Keith Allison 摄，2007 年 1 月 17 日 · 纽约尼克斯（头像球衣按游戏的太阳赛季绘制）",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0/",
    "licenseLabel": "CC BY-SA 2.0",
    "treatment": "依据照片转绘，球衣按游戏赛季绘制"
  },
  "kapono": {
    "url": "https://www.nba.com/stats/player/2574/shooting",
    "label": "人像底稿：NBA 官方本人档案；猛龙队服另有同期赛事照片"
  },
  "cook": {
    "url": "https://www.nba.com/heat/news/2009nbathreepointchampiondefendstitlehtml",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "pierce": {
    "url": "https://www.nba.com/player/1718",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "jones": {
    "url": "https://www.youtube.com/watch?v=0JxPy95ogiw",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "love": {
    "url": "https://www.gettyimages.co.nz/detail/news-photo/kevin-love-of-the-minnesota-timberwolves-celebrates-with-news-photo/139925401",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "kyrie": {
    "url": "https://bleacherreport.com/articles/1388666-cleveland-cavaliers-2012-13-season-preview-kyrie-irving-making-the-leap",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "belinelli": {
    "url": "https://www.nba.com/spurs/photos/140215_marco_belinelli_three_point_contest",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "gordon": {
    "url": "https://wallpapers.com/eric-gordon",
    "label": "人像底稿：火箭时期近照；当季球衣另外核实"
  },
  "booker": {
    "url": "https://www.si.com/nba/2018/07/08/devin-booker-suns-contract-max-deal-extension-salary",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "harris": {
    "url": "https://www.nba.com/nets/news/feature/2019/02/17/joe-harris-3-point-contest-champion",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "hield": {
    "url": "https://www.cbsnews.com/sacramento/news/buddy-hield-sacramento-kings-100k-hurrican-dorian-relief-gofundme-bahamas/",
    "label": "人像底稿：国王时期近照；2020 比赛照单独定位球衣"
  },
  "towns": {
    "url": "https://photostore.nba.com/featured/karl-anthony-towns-david-dow.html",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "herro": {
    "url": "https://photostore.nba.com/featured/2025-nba-all-star-starry-3-point-contest-jennifer-pottheiser.html",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "mullin": {
    "url": "https://www.nba.com/news/history-nba-legend-chris-mullin",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "petrovic": {
    "url": "https://www.gettyimages.com.br/detail/foto-jornal%C3%ADstica/drazen-petrovic-of-the-new-jersey-nets-looks-on-foto-jornal%C3%ADstica/669454180",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "nash": {
    "url": "https://photostore.nba.com/featured/10-steve-nash-barry-gossage.html",
    "label": "人像底稿：NBA 2005 媒体日，Barry Gossage 摄"
  },
  "korver": {
    "url": "https://www.si.com/nba/2015/04/29/atlanta-hawks-kyle-korver-sportsmanship-award",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "redick": {
    "url": "https://www.si.com/nba/2017/07/01/jj-redick-philadelphia-sixers-free-agency-grades",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "scott": {
    "url": "https://orlandomagicdaily.com/2022/08/11/orlando-magic-shooting-month-dennis-scott-torches-the-shortened-3-point-line/",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "horry": {
    "url": "https://www.mysanantonio.com/sports/spurs/article/Spurs-archives-Horry-is-Mr-Big-Shot-in-Finals-6709125.php",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "terry": {
    "url": "https://www.gettyimages.fi/detail/uutiskuva/jason-terry-of-the-dallas-mavericks-shoots-against-eddie-uutiskuva/115949766",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "durant": {
    "url": "https://www.basketballnetwork.net/old-school/when-kevin-durant-said-he-wanted-to-spend-his-career-with-okc-thunder",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  },
  "harden": {
    "url": "https://www.si.com/nba/rockets/onsi/news/james-harden-anniversary-61-points-spurs-march-2019",
    "label": "人像底稿：真人照片（肤色、五官及发型）"
  }
};

export const photoPortraitReferences = Object.freeze(Object.assign(Object.create(null), references));
// Version changed players individually so all previously deployed URLs stay immutable.
const revisions = new Map([['lebron', 'v6'], ['allen', 'v4'], ['lillard', 'v4'], ['richardson', 'v4']]);
const curryReactions = Object.freeze({ made: 'curry-made', miss: 'curry-miss', hot: 'curry-focus' });
const warmed = new Set();

export function photoPortraitAsset(id, mood = 'ready') {
  if (typeof id !== 'string' || !Object.hasOwn(photoPortraitReferences, id)) return '';
  const name = id === 'curry' && Object.hasOwn(curryReactions, mood) ? curryReactions[mood] : id;
  return `/portraits/${revisions.get(id) ?? 'v1'}/${name}.webp`;
}

// Warm only the selected player's extra frames, never the whole roster.
export function preloadPortraitReactions(id) {
  if (id !== 'curry' || warmed.has(id)) return;
  warmed.add(id);
  for (const mood of Object.keys(curryReactions)) {
    const img = new Image();
    img.decoding = 'async';
    img.fetchPriority = 'low';
    img.src = photoPortraitAsset(id, mood);
  }
}
