/* Shared lead sender: saves to Supabase web_leads and emails Billy. */
(function(){
  var SUPA=['https://vyqewievemmjjueqgpsr.supabase.co','sb_publishable_1sOtZKoOzGziAgAOhV-9_Q_s-Ju-zsO'];
  window.sendLead=function(d, email){
    d.page_url=(location.href||'').slice(0,300);
    if(d.message) d.message=String(d.message).slice(0,2000);
    return fetch(SUPA[0]+'/rest/v1/web_leads',{method:'POST',headers:{apikey:SUPA[1],Authorization:'Bearer '+SUPA[1],'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify(d)})
      .then(function(r){ if(!r.ok) throw new Error('save failed');
        if(email){ email._template='table';
          fetch('https://formsubmit.co/ajax/billyheinzman@gmail.com',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(email)}).catch(function(){}); }
        if(window.va) window.va('event',{name:'lead',data:{type:d.source||'site'}});
      });
  };
})();
