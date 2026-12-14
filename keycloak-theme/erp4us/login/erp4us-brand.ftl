<#-- ERP4US branding for the shared page frame. Values come only from realm
     attributes and theme properties, are limited to allowlists and are
     rendered with FreeMarker's HTML escaping. -->
<#assign accents = ["teal", "blue", "indigo", "slate", "plum"]>
<#assign logos = ["erp4us", "installation-logo.svg", "installation-logo.png", "installation-logo.webp"]>

<#-- A realm attribute overrides the theme property of the same name. -->
<#function setting key>
    <#local value = (((realm.attributes)!{})[key])!"">
    <#if !value?has_content>
        <#local value = properties[key]!"">
    </#if>
    <#return value?replace("\\s+", " ", "r")?trim>
</#function>

<#function accent>
    <#local value = setting("erp4usAccent")?lower_case>
    <#return accents?seq_contains(value)?then(value, "teal")>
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
    <div class="erp-brand__story">
        <p class="erp-brand__claim">${msg("erp4usBrandClaim")}</p>
        <p class="erp-brand__lead">${msg("erp4usBrandLead")}</p>
    </div>
    <@art/>
</#macro>

<#-- Original decorative artwork: connected process steps leading to a record. -->
<#macro art>
    <svg class="erp-brand__art" viewBox="0 0 440 280" aria-hidden="true" focusable="false">
        <defs>
            <pattern id="erp-art-dots" width="22" height="22" patternUnits="userSpaceOnUse">
                <circle cx="1.5" cy="1.5" r="1.5"/>
            </pattern>
        </defs>
        <rect class="erp-art__dots" x="0" y="0" width="440" height="280" fill="url(#erp-art-dots)"/>
        <path class="erp-art__line" d="M124 150H152a8 8 0 0 1 8 8V212a8 8 0 0 0 8 8H186M214 220H242a8 8 0 0 0 8-8V158a8 8 0 0 1 8-8H276"/>
        <path class="erp-art__flow" d="M37 150H96M124 150H152a8 8 0 0 0 8-8V88a8 8 0 0 1 8-8H186M214 80H242a8 8 0 0 1 8 8V142a8 8 0 0 0 8 8H276M304 150H330"/>
        <circle class="erp-art__start" cx="30" cy="150" r="7"/>
        <g class="erp-art__node">
            <rect x="96" y="136" width="28" height="28" rx="7"/>
            <rect x="186" y="66" width="28" height="28" rx="7"/>
            <rect class="erp-art__node--muted" x="186" y="206" width="28" height="28" rx="7"/>
            <rect class="erp-art__node--current" x="276" y="136" width="28" height="28" rx="7"/>
        </g>
        <g class="erp-art__record">
            <rect x="330" y="100" width="90" height="100" rx="12"/>
            <path d="M348 128h40M348 150h54M348 172h30"/>
        </g>
        <g class="erp-art__done">
            <circle cx="420" cy="100" r="12"/>
            <path d="m414.5 100 4 4 7-8"/>
        </g>
    </svg>
</#macro>
