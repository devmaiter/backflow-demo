(function(){try{var K="backline-hora",D0=Date,r=D0.now.bind(D0),o=0,puesto=false;if(localStorage.getItem("backline-sin-hora"))return;
function poner(x){o=x;if(puesto)return;puesto=true;class D extends D0{constructor(...a){a.length?super(...a):super(r()+o)}static now(){return r()+o}}window.Date=D;}
var g=+localStorage.getItem(K)||0;if(Math.abs(g)>30000)poner(g);
var t0=r();fetch("version.json?hora="+t0,{cache:"no-store"}).then(function(x){var d=D0.parse(x.headers.get("date")||"");if(!d)return;var off=d+(r()-t0)/2-r();if(Math.abs(off)>30000){poner(off);localStorage.setItem(K,String(Math.round(off)));}else{o=0;localStorage.removeItem(K);}}).catch(function(){});}catch(e){}})();
