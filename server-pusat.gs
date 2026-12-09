// ============================================================
//  SERVER PUSAT - Administrasi Kelas  (KHUSUS PEMILIK APLIKASI)
//  Dipasang SATU KALI di akun Google Anda. Guru lain tidak perlu
//  membuat apa pun: cukup memasukkan Kode Akses dari Anda.
// ============================================================

// >>> GANTI kunci ini dengan kunci rahasia Anda (huruf/angka bebas, min. 8 karakter).
// >>> Kunci inilah satu-satunya yang bisa membuat/mencabut Kode Akses.
var ADMIN_KEY = 'GANTI-KUNCI-INI';

var ROOT_NAME = 'AdministrasiKelas-Pusat';
var PIN_TTL = 10 * 60 * 1000;      // kode 4 digit berlaku 10 menit
var MAX_DEV_DEFAULT = 2;           // default: 2 perangkat (laptop + HP) per Kode Akses
var ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function out_(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);}
function root_(){var it=DriveApp.getFoldersByName(ROOT_NAME);return it.hasNext()?it.next():DriveApp.createFolder(ROOT_NAME);}
function sub_(r,n){var it=r.getFoldersByName(n);return it.hasNext()?it.next():r.createFolder(n);}
function file_(f,n){var it=f.getFilesByName(n);return it.hasNext()?it.next():null;}
function read_(f,n,def){var x=file_(f,n);if(!x)return def;try{return JSON.parse(x.getBlob().getDataAsString());}catch(e){return def;}}
function write_(f,n,obj){var s=JSON.stringify(obj);var x=file_(f,n);if(x)x.setContent(s);else f.createFile(n,s,MimeType.PLAIN_TEXT);}
function safe_(id){return String(id).replace(/[^A-Za-z0-9_-]/g,'');}
function now_(){return new Date().getTime();}
function norm_(c){return String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'');}
function randCode_(n){var u=Utilities.getUuid().replace(/-/g,''),s='',i;for(i=0;i<n;i++)s+=ALPHA.charAt(parseInt(u.substr(i*2,2),16)%32);return s;}
function randPin_(){var u=Utilities.getUuid().replace(/-/g,'');var n=parseInt(u.substr(0,8),16)%10000;return ('000'+n).slice(-4);}

// pembatas percobaan salah (anti tebak-tebakan)
function gateLocked_(r,name,max,win){var f=read_(r,name,{n:0,t:0});if(now_()-f.t>win)return false;return f.n>=max;}
function gateFail_(r,name,win){var f=read_(r,name,{n:0,t:0});if(now_()-f.t>win)f={n:0,t:0};f.n++;f.t=now_();write_(r,name,f);}
function gateClear_(r,name){write_(r,name,{n:0,t:0});}

function doGet(){return out_({ok:true,msg:'Administrasi Kelas - server pusat aktif'});}

function doPost(e){
  var q;
  try{q=JSON.parse(e.postData.contents);}catch(x){return out_({ok:false,err:'permintaan tidak valid'});}
  var a=String(q.action||'');
  var readOnly=(a==='pull'||a==='getPhoto'||a==='ping');
  var lock=LockService.getScriptLock();
  var locked=false;
  try{
    if(!readOnly){lock.waitLock(30000);locked=true;}
    var r=root_();
    if(a.indexOf('admin')===0)return admin_(r,q,a);
    if(a==='activate')return activate_(r,q);
    if(a==='join')return join_(r,q);

    // ---- aksi terautentikasi: token = KODE.KUNCIPERANGKAT ----
    var t=String(q.token||'').split('.');
    var code=norm_(t[0]),dk=String(t[1]||'');
    var L=read_(r,'licenses.json',{});
    var li=L[code];
    if(!li)return out_({ok:false,err:'lisensi-invalid'});
    if(li.revoked)return out_({ok:false,err:'lisensi-dicabut'});
    var dv=null,i;
    for(i=0;i<li.devices.length;i++)if(li.devices[i].dk===dk&&dk)dv=li.devices[i];
    if(!dv)return out_({ok:false,err:'perangkat-tidak-terdaftar'});

    if(a==='pair'){
      var pins=read_(r,'pins.json',{}),k,n=now_();
      for(k in pins)if(pins[k].exp<n||pins[k].code===code)delete pins[k];
      var pin,tries=0;do{pin=randPin_();tries++;}while(pins[pin]&&tries<50);
      pins[pin]={code:code,exp:n+PIN_TTL};
      write_(r,'pins.json',pins);
      return out_({ok:true,pin:pin,ttl:PIN_TTL});
    }

    var f=sub_(r,'L_'+code);
    var st=read_(f,'state.json',null);
    var photos=read_(f,'photos.json',[]);
    if(a==='ping')return out_({ok:true,rev:st?st.rev:0,photos:photos});
    if(a==='pull'){
      if(!st)return out_({ok:true,empty:true,rev:0,photos:photos});
      if(q.rev===st.rev)return out_({ok:true,same:true,rev:st.rev,epoch:st.epoch,photos:photos});
      return out_({ok:true,rev:st.rev,epoch:st.epoch,state:st.state,photos:photos});
    }
    if(a==='push'){
      var cur=st?st.rev:0;
      if(q.baseRev!==cur)return out_({ok:true,conflict:true,rev:cur});
      var nr=cur+1;
      write_(f,'state.json',{rev:nr,epoch:q.epoch,state:q.state});
      dv.last=now_();li.last=dv.last;write_(r,'licenses.json',L);
      if(q.keep&&q.keep.length!==undefined){
        var keep={},j;for(j=0;j<q.keep.length;j++)keep[q.keep[j]]=1;
        var left=[];
        for(j=0;j<photos.length;j++){
          var id=photos[j];
          if(keep[id]){left.push(id);continue;}
          var x=file_(f,'foto_'+safe_(id)+'.txt');
          if(x&&(now_()-x.getLastUpdated().getTime())<86400000){left.push(id);continue;}
          if(x)x.setTrashed(true);
        }
        if(left.length!==photos.length){photos=left;write_(f,'photos.json',photos);}
      }
      return out_({ok:true,rev:nr,photos:photos});
    }
    if(a==='putPhoto'){
      var nm='foto_'+safe_(q.id)+'.txt';var ex=file_(f,nm);
      if(ex)ex.setContent(q.data);else f.createFile(nm,q.data,MimeType.PLAIN_TEXT);
      if(photos.indexOf(q.id)<0){photos.push(q.id);write_(f,'photos.json',photos);}
      return out_({ok:true});
    }
    if(a==='getPhoto'){
      var g=file_(f,'foto_'+safe_(q.id)+'.txt');
      return out_({ok:true,data:g?g.getBlob().getDataAsString():null});
    }
    return out_({ok:false,err:'aksi tidak dikenal'});
  }catch(err){
    return out_({ok:false,err:String(err)});
  }finally{
    if(locked){try{lock.releaseLock();}catch(x2){}}
  }
}

// Perangkat PERTAMA mengaktifkan Kode Akses. Kode yang sudah dipakai TIDAK bisa
// dipakai lagi di perangkat lain (perangkat berikutnya wajib lewat kode 4 digit).
function activate_(r,q){
  if(gateLocked_(r,'fail_act.json',10,15*60000))return out_({ok:false,err:'terkunci'});
  var code=norm_(q.code),dk=String(q.dk||'');
  var L=read_(r,'licenses.json',{}),li=L[code];
  if(!li||dk.length<16){gateFail_(r,'fail_act.json',15*60000);return out_({ok:false,err:'kode-salah'});}
  if(li.revoked)return out_({ok:false,err:'kode-dicabut'});
  var i;for(i=0;i<li.devices.length;i++)if(li.devices[i].dk===dk)return out_({ok:true,label:li.label,max:li.max,code:code});
  if(li.devices.length>0)return out_({ok:false,err:'kode-sudah-dipakai'});
  li.devices.push({dk:dk,added:now_(),ua:String(q.ua||'').slice(0,60),last:0});
  write_(r,'licenses.json',L);
  return out_({ok:true,label:li.label,max:li.max,code:code});
}

// Perangkat KEDUA/KETIGA bergabung memakai kode 4 digit dari perangkat yang sudah aktif.
function join_(r,q){
  if(gateLocked_(r,'fail_pin.json',8,10*60000))return out_({ok:false,err:'terkunci'});
  var pin=String(q.pin||''),dk=String(q.dk||'');
  var pins=read_(r,'pins.json',{}),p=pins[pin];
  if(!p||p.exp<now_()||dk.length<16){gateFail_(r,'fail_pin.json',10*60000);return out_({ok:false,err:'pin-salah'});}
  var L=read_(r,'licenses.json',{}),li=L[p.code];
  if(!li||li.revoked)return out_({ok:false,err:'kode-dicabut'});
  var i,have=false;for(i=0;i<li.devices.length;i++)if(li.devices[i].dk===dk)have=true;
  if(!have){
    if(li.devices.length>=li.max)return out_({ok:false,err:'perangkat-penuh'});
    li.devices.push({dk:dk,added:now_(),ua:String(q.ua||'').slice(0,60),last:0});
    write_(r,'licenses.json',L);
  }
  delete pins[pin];write_(r,'pins.json',pins);
  return out_({ok:true,code:p.code,label:li.label,max:li.max});
}

// Hanya PEMILIK (butuh ADMIN_KEY)
function admin_(r,q,a){
  if(ADMIN_KEY==='GANTI-KUNCI-INI'||String(ADMIN_KEY).length<8)return out_({ok:false,err:'kunci-belum-diatur'});
  if(gateLocked_(r,'fail_adm.json',5,15*60000))return out_({ok:false,err:'terkunci'});
  if(String(q.adminKey||'')!==ADMIN_KEY){gateFail_(r,'fail_adm.json',15*60000);return out_({ok:false,err:'kunci-salah'});}
  gateClear_(r,'fail_adm.json');
  var L=read_(r,'licenses.json',{}),code,k;
  if(a==='adminList'){
    var rows=[];
    for(k in L){var li=L[k];rows.push({code:k,label:li.label,max:li.max,revoked:!!li.revoked,created:li.created,last:li.last||0,
      devices:li.devices.map(function(d){return {added:d.added,ua:d.ua,last:d.last};})});}
    rows.sort(function(x,y){return y.created-x.created;});
    return out_({ok:true,rows:rows});
  }
  if(a==='adminCreate'){
    var label=String(q.label||'').slice(0,60);if(!label)return out_({ok:false,err:'nama wajib diisi'});
    var max=Math.max(1,Math.min(5,parseInt(q.max,10)||MAX_DEV_DEFAULT));
    do{code=randCode_(8);}while(L[code]);
    L[code]={label:label,max:max,revoked:false,created:now_(),devices:[]};
    write_(r,'licenses.json',L);
    return out_({ok:true,code:code});
  }
  code=norm_(q.code);
  if(!L[code])return out_({ok:false,err:'kode tidak ditemukan'});
  if(a==='adminRevoke'){L[code].revoked=!!q.revoked;write_(r,'licenses.json',L);return out_({ok:true});}
  if(a==='adminReset'){L[code].devices=[];write_(r,'licenses.json',L);return out_({ok:true});}
  if(a==='adminDelete'){delete L[code];write_(r,'licenses.json',L);return out_({ok:true});}
  return out_({ok:false,err:'aksi tidak dikenal'});
}
