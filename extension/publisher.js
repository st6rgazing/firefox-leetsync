"use strict";
const callbackField=document.getElementById("callback");
callbackField.value=browser.identity.getRedirectURL();
callbackField.onclick=()=>callbackField.select();
