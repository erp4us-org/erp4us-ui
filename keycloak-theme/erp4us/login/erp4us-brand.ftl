<#-- ERP4US branding for the shared page frame. Values come only from realm
     attributes and theme properties, are limited to allowlists and are
     rendered with FreeMarker's HTML escaping. -->
<#assign logos = ["erp4us", "installation-logo.svg", "installation-logo.png", "installation-logo.webp"]>

<#-- A realm attribute overrides the theme property of the same name. -->
<#function setting key>
    <#local value = (((realm.attributes)!{})[key])!"">
    <#if !value?has_content>
        <#local value = properties[key]!"">
    </#if>
    <#return value?replace("\\s+", " ", "r")?trim>
</#function>

<#function installationName>
    <#local value = setting("erp4usInstallationName")>
    <#if value?length gt 64>
        <#local value = value[0..<64]?trim>
    </#if>
    <#return value>
</#function>

<#function logoFile>
    <#local value = setting("erp4usLogo")>
    <#return (value != "erp4us" && logos?seq_contains(value))?then(value, "erp4us-symbol.svg")>
</#function>

<#macro header>
    <#local name = installationName()>
    <div id="kc-header-wrapper" class="erp-brand__identity">
        <img class="erp-brand__logo" src="${url.resourcesPath}/img/${logoFile()}" alt="" width="40" height="40">
        <span class="erp-brand__names">
            <span class="erp-brand__product">erp<span class="erp-brand__four">4</span>us</span>
            <#if name?has_content><span class="erp-brand__installation">${name}</span></#if>
        </span>
    </div>
    <@art/>
</#macro>

<#-- Decorative process: quotation, order, purchase, goods receipt, shipment and
     invoice as Lucide icons (ISC), no labels. The lines slowly move between three
     layouts; prefers-reduced-motion gets a still frame. The SVGs follow the
     color scheme themselves. -->
<#macro art>
    <picture class="erp-brand__art">
        <source srcset="${url.resourcesPath}/img/process-flow-still.svg" media="(prefers-reduced-motion: reduce)">
        <img src="${url.resourcesPath}/img/process-flow.svg" alt="" width="560" height="480">
    </picture>
</#macro>
