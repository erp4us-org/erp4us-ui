<#-- ERP4US: replaces the empty keycloak.v2 footer hook with a neutral help hint
     on the first sign-in step and a link to the documentation on every page.
     Realm localization can override the texts. -->
<#macro content>
    <#if pageId == "login" || pageId == "login-username" || pageId == "login-password">
        <p class="erp-help">${msg("erp4usSignInHelp")}</p>
    </#if>
    <p class="erp-footer"><a href="https://erp4us-org.github.io/docs/" target="_blank" rel="noopener noreferrer">${msg("erp4usDocumentation")}</a></p>
</#macro>
