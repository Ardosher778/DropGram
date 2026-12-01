(() => {
  const releases = [
    {version:'16.3', date:'24.11.26', items:['“Mening musiqam” pleyerida ovoz balandligi va trek nomi/ijrochisini tahrirlash. Uzoq pauzadan keyin audio jim qolib ketmasligi tuzatildi; profildan o‘chirilgan trek serverdan ham o‘chadi.','“Yangi yil kapsulasi” shaxsiy chatlarda: har bir suhbatdoshga bittadan, belgilangan vaqtda ochiladi.']},
    {version:'16.2', date:'24.11.26', items:['Paxta News kanalidagi bonus yulduzlarni ilova ichida bitta tugma bilan olish.']},
    {version:'16.1', date:'24.11.26', items:['To‘plamlardagi animatsiyali emoji bilan emoji-status qo‘yish.']},
    {version:'16.0', date:'22.11.26', items:['Yangi yil kapsulasi: xabarni 1-yanvar 00:00 gacha yoki suhbatdosh tug‘ilgan kunigacha muhrlash.']},
    {version:'15.10', date:'19.11.26', items:['Kanal tugmasi orqali bonus yulduzlar promo-kodsiz beriladi.']},
    {version:'15.9', date:'18.11.26', items:['“Vice City” mavsumiy bezagi va kuchsiz qurilmalardagi unumdorlik yaxshilandi.']},
    {version:'15.8', date:'18.11.26', items:['Sovg‘ani anonim yuborish va uzun profil nomlarini ekranga mos ko‘rsatish.']},
    {version:'15.7', date:'17.11.26', items:['Chatlar ro‘yxati ustidagi hikoyalar ko‘rinishi tuzatildi.']},
    {version:'15.6', date:'16.11.26', items:['Xatolar tuzatildi va xavfsizlik kuchaytirildi.']},
    {version:'15.5', date:'16.11.26', items:['Bir qurilmada bir nechta akkaunt; inline-botlar; shaxsiy chatda uzatishni cheklash; hamyon va yulduzlar tarixi.']},
    {version:'15.4', date:'13.11.26', items:['Yulduzlarni istalgan miqdorda xarid qilish imkoniyati. Xatolar tuzatildi.']},
    {version:'15.3', date:'13.11.26', items:['Chatning yangilangan tepa qismi, videodan emoji yaratish va ovozli/video xabar tugmasi tuzatishlari.']},
    {version:'15.2', date:'12.11.26', items:['Katta auksion stavkalari, yashirin matn ko‘rinishi va uzilgan internetdan keyin chatni qayta yuklash.']},
    {version:'15.1', date:'12.11.26', items:['Guruh xabari ko‘rilganini ko‘rish; kompyuter bildirishnomalarini boshqarish.']},
    {version:'15.0', date:'12.11.26', items:['Yangi PaxtaGram belgisi va Windows ilovasi.']},
    {version:'14.15', date:'11.11.26', items:['Profil musiqasiga ovozli klip qo‘shish.']},
    {version:'14.14', date:'11.11.26', items:['Avval rad etilgan audio treklarni qabul qilish, xabarlarni sudrab tanlash va tezroq rasm yuborish.']},
    {version:'14.13', date:'11.11.26', items:['Profil pleylisti, trekni saqlash, xabarlarni ko‘p tanlash va chatdan audio qo‘shish.']},
    {version:'14.12', date:'11.11.26', items:['Ilova, yuqoridagi chatlar va profildagi sovg‘alarni tezroq yuklash.']},
    {version:'14.11', date:'09.11.26', items:['Server javob tezligi va katta sovg‘a to‘plamlarini ochish yaxshilandi.']},
    {version:'14.10', date:'09.11.26', items:['Guruhdagi onlayn a’zolar soni va a’zolar ro‘yxati tuzatildi.']},
    {version:'14.9', date:'08.11.26', items:['Telefonda emoji/GIF/stiker qidiruvi, chatni ikki tomondan o‘chirish va bot boshqaruvi yaxshilandi.']},
    {version:'14.8', date:'07.11.26', items:['Kanal profili uchun sovg‘alar va kanal nomidan sovg‘a yaratish.']},
    {version:'14.7', date:'07.11.26', items:['Kuzgi mavsumiy bezak.']},
    {version:'14.6', date:'07.11.26', items:['Animatsiyali emojilar ravonroq va tezroq ishlaydi.']},
    {version:'14.5', date:'06.11.26', items:['Ilovani yangilash tugmasi tuzatildi.']},
    {version:'14.4', date:'05.11.26', items:['Xatolar tuzatildi.']},
    {version:'14.3', date:'05.11.26', items:['Tungi mavzu.']},
    {version:'14.2', date:'05.11.26', items:['Tungi mavzudagi ko‘k tus olib tashlandi.']}
  ];

  function openNews() {
    let modal = document.getElementById('dg-release-notes');
    if (!modal) {
      modal = document.createElement('section');
      modal.id = 'dg-release-notes';
      modal.className = 'dg-news-backdrop';
      modal.setAttribute('role','dialog');
      modal.setAttribute('aria-modal','true');
      modal.setAttribute('aria-labelledby','dg-news-title');
      modal.innerHTML = `<article class="dg-news-card"><header class="dg-news-header"><div><span class="dg-news-kicker">DROPGRAM • CHANGELOG</span><h2 id="dg-news-title">Yangiliklar</h2><p>Versiyalar va o‘zgarishlar tarixi</p></div><button class="dg-news-close" type="button" aria-label="Yopish">×</button></header><div class="dg-news-list">${releases.map((release,index)=>`<section class="dg-release ${index===0?'latest':''}"><div class="dg-release-meta"><strong>${release.version}${index===0?'<span class="dg-latest-tag">ENG YANGI</span>':''}</strong><time>${release.date}</time></div><ul>${release.items.map(item=>`<li>${item}</li>`).join('')}</ul></section>`).join('')}</div></article>`;
      document.body.appendChild(modal);
      modal.querySelector('.dg-news-close').onclick=()=>modal.classList.remove('open');
      modal.addEventListener('click',event=>{if(event.target===modal)modal.classList.remove('open');});
      document.addEventListener('keydown',event=>{if(event.key==='Escape')modal.classList.remove('open');});
    }
    modal.classList.add('open');
    modal.querySelector('.dg-news-close').focus();
  }

  function addButton() {
    if (document.getElementById('dg-news-button')) return;
    if (!document.getElementById('messenger')) return;
    const button=document.createElement('button');
    button.id='dg-news-button';button.className='dg-news-button';button.type='button';
    button.innerHTML='<span aria-hidden="true">✦</span><span>Yangiliklar</span>';
    button.title='Yangiliklar va versiyalar';button.onclick=openNews;
    document.body.appendChild(button);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',addButton);else addButton();
  new MutationObserver(addButton).observe(document.documentElement,{childList:true,subtree:true});
})();
