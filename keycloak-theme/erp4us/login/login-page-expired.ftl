<#-- Derived from Keycloak 26.8.2 themes/base/login/login-page-expired.ftl
     (Apache-2.0). ERP4US change: the same restart and continue URLs are
     offered as labelled actions instead of two "click here" links. -->
<#import "template.ftl" as layout>
<#import "buttons.ftl" as buttons>
<@layout.registrationLayout; section>
    <#if section = "header">
        ${msg("pageExpiredTitle")}
    <#elseif section = "form">
        <p id="instruction1" class="instruction">${msg("erp4usPageExpiredDescription")}</p>
        <@buttons.actionGroup>
            <@buttons.buttonLink id="loginRestartLink" href=url.loginRestartFlowUrl label="erp4usRestartLogin" class=["kcButtonPrimaryClass", "kcButtonBlockClass"]/>
            <@buttons.buttonLink id="loginContinueLink" href=url.loginAction label="erp4usContinueLogin"/>
        </@buttons.actionGroup>
    </#if>
</@layout.registrationLayout>
