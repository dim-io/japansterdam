// A quote belongs to one exact bag/country selection. Late replies cannot revive an old total.
export function createQuoteState(request, onChange) {
 let version=0,latest=null;
 const key=(slugs,country)=>JSON.stringify([slugs,country]);
 return {
  reset(){version++;latest=null;},
  current(slugs,country){return latest?.key===key(slugs,country)?latest.quote:null;},
  async load(slugs,country){
   const ticket=++version,selection=key(slugs,country);latest=null;
   if(!country||!slugs.length){onChange({status:'idle'});return;}
   onChange({status:'loading'});
   try{
    const quote=await request([...slugs],country);
    if(ticket!==version)return;
    latest={key:selection,quote};onChange({status:'ready',quote});
   }catch(error){if(ticket===version)onChange({status:'error',error});}
  },
 };
}
