<#-- ERP4US: replaces the empty keycloak.v2 footer hook with a neutral help hint
     on the first sign-in step. Realm localization can override the text. -->
<#macro content>
    <#if pageId == "login" || pageId == "login-username" || pageId == "login-password">
        <p class="erp-help">${msg("erp4usSignInHelp")}</p>
    </#if>
</#macro>
