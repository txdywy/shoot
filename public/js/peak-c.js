const ref = (url, label) => ({ url, label });
const face = (skin, head, hair, hairColor, beard, brows, nose, detail) => (
  { skin, head, hair, hairColor, beard, band: 'none', brows, nose, detail }
);

export default {
  pierce: {
    season: '2007–08', team: '波士顿凯尔特人', teamCode: 'BOS', number: '34',
    colors: ['#f7f6f0', '#007a33', '#007a33'], jersey: 'home',
    uniform: '冠军赛季白底绿字主场版，CELTICS 字标，常规窄绿领边；不画夺冠帽。总决赛 MVP。',
    face: face('#855632', 'wide', 'buzz', '#201915', 'goatee', 'heavy', 'wide', '贴头短发、明显山羊胡，宽颧骨与厚下颌'),
    refs: [
      ref('https://www.nba.com/watch/list/collection/hall-of-fame-best-of-paul-pierce', 'NBA 2008 总决赛 MVP 影片／白色 34 号'),
      ref('https://www.gettyimages.co.uk/detail/news-photo/paul-pierce-of-the-boston-celtics-celebrates-a-play-against-news-photo/81466429', '2008 总决赛比赛照片，不戴冠军帽'),
    ],
  },
  jones: {
    season: '2010–11', team: '迈阿密热火', teamCode: 'MIA', number: '22',
    colors: ['#a5112f', '#19151b', '#f6f6f7'], jersey: 'alternate',
    uniform: '三分大赛所穿红底 MIAMI，白字黑边、侧边深色；不是同场于 2025 年出现的热火 Nike 款。',
    face: face('#8b5539', 'long', 'buzz', '#181411', 'none', 'straight', 'medium', '高额头与贴头短发，眼窝深、长脸和收拢下巴'),
    refs: [
      ref('https://www.youtube.com/watch?v=0JxPy95ogiw', '2011 三分大赛实况可见红色 22 号'),
      ref('https://www.nba.com/heat/news/jones_three_point_shootout_2011.html', '热火官方参赛公告'),
      ref('https://cdn.nba.com/teams/uploads/sites/1610612748/2023/11/2023-24-Miami-Heat-Media-Guide_39884007.pdf#page=496', '热火媒体指南：James Jones，22 号'),
    ],
  },
  love: {
    season: '2011–12', team: '明尼苏达森林狼', teamCode: 'MIN', number: '42',
    colors: ['#181c25', '#2869a5', '#f0efef'], jersey: 'alternate',
    uniform: '2012 三分大赛冠军，赛场黑色 alternate，WOLVES 白字、蓝灰曲线侧条；避免套用唐斯蓝树纹款。',
    face: face('#ca946f', 'wide', 'wave', '#362423', 'stubble', 'heavy', 'long', '浓眉和略蓬松的深棕短发，宽脸、方下颌；不画后来那种厚长胡'),
    refs: [
      ref('https://www.gettyimages.co.nz/detail/news-photo/kevin-love-of-the-minnesota-timberwolves-celebrates-with-news-photo/139925401', '2012 三分冠军颁奖照可见 WOLVES 黑色 42 号'),
      ref('https://www.reutersconnect.com/item/kevin-love-of-the-minnesota-timberwolves-competes-in-the-three-point-contest-during-the-nba-all-star-weekend-in-orlando/dGFnOnJldXRlcnMuY29tLDIwMTI6bmV3c21sX0xNMkU4MlEwOVFHMDE', 'Reuters 同场投篮照'),
    ],
  },
  kyrie: {
    season: '2012–13', team: '克利夫兰骑士', teamCode: 'CLE', number: '2',
    colors: ['#f8f5ef', '#ffb81c', '#6f233f'], jersey: 'home',
    uniform: '骑士当季白底 CAVALIERS 酒红字与金边。2013 三分赛冠军照为蓝色 EAST 上衣，不能拿来当骑士队服。',
    face: face('#a46943', 'oval', 'buzz', '#1c1715', 'short', 'heavy', 'medium', '短发边线齐，连到下颌的薄短胡，不画后期大蓬发或长胡'),
    refs: [
      ref('https://www.nba.com/cavaliers/photogallery/orlcle-130208', '骑士官方 2013 年 2 月比赛图库，白色 2 号'),
      ref('https://www.nba.com/cavaliers/photogallery/asw-130216', '骑士官方三分赛相册，可参考面部'),
    ],
  },
  belinelli: {
    season: '2013–14', team: '圣安东尼奥马刺', teamCode: 'SAS', number: '3',
    colors: ['#f2f2f1', '#a2a6ab', '#171719'], jersey: 'home',
    uniform: '三分大赛冠军照片所示马刺白底 SPURS 黑字，银灰/黑领边，黑侧条；2014 冠军赛季。',
    face: face('#c18a69', 'long', 'wave', '#382820', 'short', 'arched', 'long', '深棕卷翘上扬、侧鬓接短胡，下巴有尖角，鼻梁长'),
    refs: [
      ref('https://www.nba.com/spurs/photos/140215_marco_belinelli_three_point_contest', '马刺官方冠军持杯照，白色 3 号'),
      ref('https://www.nba.com/watch/video/channels/allstar/2014/02/16/20140215-3pt-play11.nba', 'NBA 加赛官方影片'),
    ],
  },
  gordon: {
    season: '2016–17', team: '休斯敦火箭', teamCode: 'HOU', number: '10',
    colors: ['#18181c', '#ce143b', '#f3f2f2'], jersey: 'alternate',
    uniform: '2016–17 黑色 alternate，HOUSTON 胸标及白号加红色描边、红腋侧细线；Adidas 时代，非后来的 Nike Statement。',
    face: face('#9c6845', 'round', 'buzz', '#201713', 'stubble', 'heavy', 'wide', '圆脸宽颊、低位贴头短发，嘴周与下颌少量胡茬'),
    refs: [
      ref('https://www.nba.com/rockets/gallery/eric-gordon-top-photos-2016-17-season', '火箭官方赛季图片，黑色 10 号'),
      ref('https://www.nba.com/rockets/gallery/photos-eric-gordon-2017-3-pt-contest-winner', '火箭官方三分大赛冠军相册'),
    ],
  },
  booker: {
    season: '2017–18', team: '菲尼克斯太阳', teamCode: 'PHX', number: '1',
    colors: ['#30216b', '#f1f0ef', '#ec762b'], jersey: 'road',
    uniform: 'Nike 首季紫色 Icon，白色 PHOENIX 胸标搭橙色 1 号和领口双方色细边；不照搬三分大赛的紫色暖身短袖。',
    face: face('#bc8057', 'taper', 'curls', '#271b15', 'none', 'straight', 'medium', '顶侧分明的短卷发高渐层，脸颊收窄；不要套用后来明显小胡子或发带'),
    refs: [
      ref('https://photostore.nba.com/featured/2-devin-booker-andrew-d-bernstein.html', '2018 三分冠军颁奖照片，清楚显示当季发型'),
      ref('https://www.si.com/nba/2018/07/08/devin-booker-suns-contract-max-deal-extension-salary', '2018 年太阳队比赛资料图'),
    ],
  },
  harris: {
    season: '2018–19', team: '布鲁克林篮网', teamCode: 'BKN', number: '12',
    colors: ['#27272b', '#44454a', '#f6f5f3'], jersey: 'alternate',
    uniform: '2018–19 深炭灰 Statement，白色 BKLYN 字标和 12 号，衣侧灰黑人字纹；不是 Coogi 彩边款或暖身衣。',
    face: face('#c99371', 'long', 'part', '#533b2c', 'full', 'heavy', 'long', '向侧后梳的棕短发、显著浓棕络腮胡和厚眉'),
    refs: [
      ref('https://photostore.nba.com/featured/7-joe-harris-nathaniel-s-butler.html', '2019 三分赛夺冠典礼，面部与胡须参考'),
      ref('https://photostore.nba.com/featured/joe-harris-matteo-marchi.html', 'NBA 比赛出手与球衣参考'),
      ref('https://www.nba.com/nets/news/feature/2019/02/17/joe-harris-3-point-contest-champion', '篮网官方 2019 夺冠报道'),
    ],
  },
  hield: {
    season: '2019–20', team: '萨克拉门托国王', teamCode: 'SAC', number: '24',
    colors: ['#c52033', '#8ebde8', '#f9f4ee'], jersey: 'alternate',
    uniform: '三分冠军所穿 2019–20 红色 City，浅蓝配色和白色 SACTOWN／24，不是紫色 Icon。',
    face: face('#885637', 'taper', 'twists', '#201815', 'stubble', 'straight', 'wide', '顶部短小自然卷簇、两侧短渐层；笑时长颧面与窄下巴较明显'),
    refs: [
      ref('https://bleacherreport.com/articles/2876535-buddy-hield-wins-2020-nba-3-point-contest-scores-highlights-and-reaction', '2020 三分现场红色 24 号实拍'),
      ref('https://www.nba.com/news/kings-unveil-city-edition-uniforms', 'NBA 官方红色 City Edition 说明'),
    ],
  },
  towns: {
    season: '2021–22', team: '明尼苏达森林狼', teamCode: 'MIN', number: '32',
    colors: ['#223e92', '#76b94b', '#f7f5ed'], jersey: 'alternate',
    uniform: '夺冠照片的蓝色 City Edition，WOLVES 狼爪字、白色 32 号、绿色树形边；刻意不同于乐福黑色款。',
    face: face('#a76d49', 'wide', 'curls', '#251b18', 'full', 'heavy', 'wide', '顶部短卷较浓，齐短侧鬓配覆盖下颌的深色胡须，宽颧与颌面'),
    refs: [
      ref('https://photostore.nba.com/featured/karl-anthony-towns-david-dow.html', 'NBA 2022 三分赛冠军正面人像'),
      ref('https://www.nba.com/timberwolves/timberwolves-introduce-nike-2021-22-nba-city-edition-uniform', '森林狼官方 City Edition 说明'),
    ],
  },
  herro: {
    season: '2024–25', team: '迈阿密热火', teamCode: 'MIA', number: '14',
    colors: ['#19191d', '#ad1735', '#faf4ef'], jersey: 'road',
    uniform: '2025 夺冠照示黑色 Icon，MIAMI 白字与红描线、红侧条；不是 2011 红底 Miami。',
    face: face('#cc956d', 'taper', 'buzz', '#64412d', 'none', 'straight', 'medium', '2025 夺冠照是极短整齐平头，不画早期蓬松侧分；锐窄下巴'),
    refs: [
      ref('https://photostore.nba.com/featured/2025-nba-all-star-starry-3-point-contest-jennifer-pottheiser.html', 'NBA 2025 夺冠正面照，黑色 14 号与短发'),
      ref('https://www.nba.com/news/2025-3-point-contest', 'NBA 赛事结果'),
    ],
  },
  mullin: {
    season: '1991–92', team: '金州勇士', teamCode: 'GSW', number: '17',
    colors: ['#192c73', '#ffc933', '#ffcb3f'], jersey: 'road',
    uniform: 'Run TMC 之后的蓝金勇士经典客场版，WARRIORS 弧形黄字、黄色 17 号与双细圈领口；非梦之队球服。',
    face: face('#cf9b7e', 'long', 'flat', '#67513f', 'none', 'straight', 'long', '招牌军式平头，两侧显著剃短顶部水平，长方脸、直细鼻梁'),
    refs: [
      ref('https://photostore.nba.com/featured/2-chris-mullin-rocky-widner.html', 'NBA 官方约 1992 年勇士 17 号照片'),
      ref('https://www.nba.com/news/history-nba-legend-chris-mullin', 'NBA 生涯资料'),
    ],
  },
};
