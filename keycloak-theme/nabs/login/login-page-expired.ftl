<#-- Derived from Keycloak 26.8.2 themes/base/login/login-page-expired.ftl
     (Apache-2.0). NABS change: the same restart and continue URLs are
     offered as labelled actions instead of two "click here" links. -->
<#import "template.ftl" as layout>
<#import "buttons.ftl" as buttons>
<@layout.registrationLayout; section>
    <#if section = "header">
        ${msg("pageExpiredTitle")}
    <#elseif section = "form">
        <p id="instruction1" class="instruction">${msg("nabsPageExpiredDescription")}</p>
        <@buttons.actionGroup>
            <@buttons.buttonLink id="loginRestartLink" href=url.loginRestartFlowUrl label="nabsRestartLogin" class=["kcButtonPrimaryClass", "kcButtonBlockClass"]/>
            <@buttons.buttonLink id="loginContinueLink" href=url.loginAction label="nabsContinueLogin"/>
        </@buttons.actionGroup>
    </#if>
</@layout.registrationLayout>
