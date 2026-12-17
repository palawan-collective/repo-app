import type {
  EvidenceFile,
  EvidenceRef,
  LicenseAssessment,
  LicenseRight,
  TreeNode,
  WhiteLabelLegal,
} from "../types";
import { githubBlobUrl } from "../github";

// Deterministic license knowledge engine. The legal/cost/white-label analysis is
// intentionally rules-based (never delegated to an LLM) so it stays auditable.

interface LicenseCatalogEntry {
  spdx: string;
  displayName: string;
  category: LicenseAssessment["category"];
  confidence: "high" | "medium" | "low";
  plainEnglish: string;
  rights: LicenseRight[];
  obligations: string[];
  restrictions: string[];
  attributionRequired: boolean;
  attributionText?: string;
  legal: WhiteLabelLegal;
  match: string[];
}

const COMMON_RIGHTS: LicenseRight[] = [
  { label: "Commercial use", allowed: true, note: "You may use the software for commercial purposes." },
  { label: "Modification", allowed: true, note: "You may modify the source code." },
  { label: "Distribution", allowed: true, note: "You may distribute original or modified copies." },
  { label: "Private use", allowed: true, note: "You may use and modify it privately." },
];

const PERMISSIVE_LEGAL: WhiteLabelLegal = {
  verdict: "Favorable",
  score: 88,
  summary:
    "A permissive license permits rebranding, closed-source derivatives and commercial resale, provided copyright and license notices are retained. It does NOT transfer the original project's trademarks, name or logo.",
  conditions: [
    "Keep the original copyright notice and the full license text in all copies or substantial portions.",
    "Do not use the original project name, logo or contributors to endorse your product without permission (trademark is not licensed).",
    "If the project ships a NOTICE file (Apache-2.0), retain its attribution notices.",
  ],
  limitations: [
    "The license covers the repository's own code only — dependencies, hosted services, trademarks and bundled assets may have different terms.",
    "No warranty or liability protection is provided; you accept the software 'as is'.",
  ],
};

const CATALOG: LicenseCatalogEntry[] = [
  {
    spdx: "MIT",
    displayName: "MIT License",
    category: "permissive",
    confidence: "high",
    plainEnglish:
      "The MIT License is short and permissive. Anyone may use, copy, modify, merge, publish, distribute, sublicense and sell copies of the software, including in proprietary and rebranded products. The only duty is to include the original copyright notice and the MIT license text in every substantial copy. The authors provide no warranty and accept no liability. Rebranding the code itself is straightforward, but the MIT license does not grant rights to the original project's name or logo as trademarks.",
    rights: COMMON_RIGHTS,
    obligations: [
      "Include the original copyright notice and the MIT permission notice in all copies or substantial portions of the software.",
    ],
    restrictions: ["No trademark rights are granted.", "Authors are not liable for damages; the software is provided 'AS IS'."],
    attributionRequired: true,
    attributionText:
      "Include a 'Third-party licenses' / 'Open source notices' screen or file containing: the project name, its copyright line and the full MIT license text.",
    legal: PERMISSIVE_LEGAL,
    match: ["mit", "mit license", "expat"],
  },
  {
    spdx: "ISC",
    displayName: "ISC License",
    category: "permissive",
    confidence: "high",
    plainEnglish:
      "The ISC License is functionally equivalent to the MIT/BSD 2-Clause licenses: free use, modification, distribution and commercial exploitation, including closed-source rebranded products, with a simple requirement to retain the copyright and permission notice. No trademark rights are granted.",
    rights: COMMON_RIGHTS,
    obligations: ["Retain the copyright notice and the ISC permission notice in all copies."],
    restrictions: ["No trademark rights are granted.", "Provided 'AS IS', without warranty or liability."],
    attributionRequired: true,
    attributionText: "Preserve the project's copyright line and the ISC license text in your open-source notices.",
    legal: { ...PERMISSIVE_LEGAL, score: 88 },
    match: ["isc"],
  },
  {
    spdx: "BSD-2-Clause",
    displayName: "BSD 2-Clause License",
    category: "permissive",
    confidence: "high",
    plainEnglish:
      "The BSD 2-Clause ('Simplified BSD') License permits commercial use, modification, redistribution and white-labeling in source and binary forms, including proprietary derivatives. You must retain the copyright notice, the list of conditions and the disclaimer. It does not grant trademark rights.",
    rights: COMMON_RIGHTS,
    obligations: [
      "Redistributions of source code must retain the copyright notice, conditions list and disclaimer.",
      "Redistributions in binary form must reproduce those notices in documentation and/or other materials provided with the distribution.",
    ],
    restrictions: ["No endorsement using contributor names without permission.", "No trademark rights."],
    attributionRequired: true,
    attributionText: "Reproduce the BSD copyright notice, conditions and disclaimer in source distributions and product documentation/notices.",
    legal: PERMISSIVE_LEGAL,
    match: ["bsd-2-clause", "bsd 2-clause", "simplified bsd", "2-clause bsd"],
  },
  {
    spdx: "BSD-3-Clause",
    displayName: "BSD 3-Clause License",
    category: "permissive",
    confidence: "high",
    plainEnglish:
      "The BSD 3-Clause ('New/Revised BSD') License is permissive and business-friendly: commercial use, modification, redistribution and closed-source white-label products are allowed. Compared with BSD-2 it adds one clause — you may not use the copyright holder's or contributors' names to endorse or promote derivative products without written permission. Attribution and the disclaimer must be retained.",
    rights: COMMON_RIGHTS,
    obligations: [
      "Retain the copyright notice, conditions and disclaimer in source and binary distributions.",
      "Reproduce the notices in documentation provided with binary distributions.",
    ],
    restrictions: [
      "Do not use the project name, authors or contributors for endorsement/promotion without written permission (the third clause).",
      "No trademark rights are granted.",
    ],
    attributionRequired: true,
    attributionText: "Keep the BSD-3 copyright, conditions and disclaimer in your notices; avoid using the original project/contributor names in marketing.",
    legal: {
      ...PERMISSIVE_LEGAL,
      summary:
        "Permissive and white-label friendly, but the third BSD clause explicitly forbids using the original project or contributor names to endorse your derivative without permission — rebrand clearly and market with your own identity.",
      score: 85,
    },
    match: ["bsd-3-clause", "bsd 3-clause", "new bsd", "revised bsd", "3-clause bsd"],
  },
  {
    spdx: "Apache-2.0",
    displayName: "Apache License 2.0",
    category: "permissive",
    confidence: "high",
    plainEnglish:
      "Apache 2.0 is a permissive license suitable for commercial products and white-labeling. It explicitly grants a patent license from contributors to users, requires preservation of copyright/license/NOTICE notices, and requires you to state significant changes made to modified files. Redistributed code must keep the LICENSE and any NOTICE file contents. It does not grant permission to use the project's trade names, trademarks, service marks or product names. Rebranding and closed-source derivatives are otherwise permitted.",
    rights: [
      ...COMMON_RIGHTS,
      { label: "Patent grant", allowed: true, note: "Contributors grant an explicit patent license for their contributions." },
    ],
    obligations: [
      "Include a copy of the Apache 2.0 license with distributions.",
      "Retain copyright, patent, trademark and attribution notices in source files and in any NOTICE file.",
      "Carry the NOTICE file's attribution content into your product (e.g. an 'About / Open source notices' screen).",
      "Mark modified files with prominent change notices.",
    ],
    restrictions: [
      "No trademark/trade-name rights are granted beyond reasonable descriptive use of origin.",
      "If you sue anyone over patents in the work, your patent license terminates.",
    ],
    attributionRequired: true,
    attributionText:
      "Provide an open-source notices page with the Apache-2.0 LICENSE text and the project's NOTICE contents; mark files you changed.",
    legal: {
      verdict: "Favorable",
      score: 90,
      summary:
        "One of the safest licenses for commercial white-labeling: explicit patent grant and clear attribution rules. Rebrand the product, keep LICENSE/NOTICE attribution, and document your modifications.",
      conditions: [
        "Preserve LICENSE and NOTICE files and all attribution notices.",
        "State changes you made to Apache-licensed files.",
        "Do not use the original project/product name or logos as your brand (trademarks excluded).",
      ],
      limitations: [
        "Patent retaliation clause: patent litigation against the work ends your grant.",
        "Dependencies and external services may carry separate licenses/terms.",
      ],
    },
    match: ["apache-2.0", "apache 2.0", "apache license 2.0", "apache"],
  },
  {
    spdx: "Unlicense",
    displayName: "The Unlicense (public domain dedication)",
    category: "public-domain",
    confidence: "high",
    plainEnglish:
      "The Unlicense dedicates the work to the public domain and disclaims all warranties. You may use, modify, redistribute, rebrand and sell it without attribution obligations. In jurisdictions that do not recognize public-domain dedication, it acts as a broad permissive license. Even so, keeping a credit/NOTICE is good practice, and any trademarks, patents or third-party dependencies are unaffected.",
    rights: COMMON_RIGHTS,
    obligations: [],
    restrictions: ["No warranty; authors accept no liability.", "Trademark and third-party rights are unaffected."],
    attributionRequired: false,
    legal: {
      verdict: "Favorable",
      score: 92,
      summary: "Maximal freedom for white-labeling: no attribution condition is imposed by the license. Third-party dependencies and trademarks still need checking.",
      conditions: ["Verify that dependencies and bundled assets are similarly licensed."],
      limitations: ["Public-domain dedication effectiveness varies by jurisdiction.", "No warranty or support is included."],
    },
    match: ["unlicense", "the unlicense"],
  },
  {
    spdx: "CC0-1.0",
    displayName: "Creative Commons Zero v1.0 Universal",
    category: "public-domain",
    confidence: "high",
    plainEnglish:
      "CC0 waives all copyright and related rights to the maximum extent allowed, effectively placing the work in the public domain. It is commonly used for content, data, templates and examples rather than software code. Commercial reuse, modification and rebranding are allowed without required attribution, although attribution is ethically appreciated. Patent and trademark rights are not waived.",
    rights: COMMON_RIGHTS,
    obligations: [],
    restrictions: ["No patent or trademark waiver.", "No warranties."],
    attributionRequired: false,
    legal: {
      verdict: "Favorable",
      score: 90,
      summary: "Excellent legal freedom for rebranding content/templates. Confirm whether code in the repository is also CC0 or under a separate license.",
      conditions: ["Check for mixed licensing (e.g. code under MIT, content under CC-BY)."],
      limitations: ["Patent/trademark rights are not affected."],
    },
    match: ["cc0-1.0", "cc0", "creative commons zero"],
  },
  {
    spdx: "GPL-2.0",
    displayName: "GNU General Public License v2.0",
    category: "strong-copyleft",
    confidence: "high",
    plainEnglish:
      "GPL v2 is a strong copyleft license. You may use it commercially and modify/rebrand it, but if you distribute the software (including modified versions or works that include GPL code), you must make the complete corresponding source code available under GPL v2 to recipients, with the same freedoms. A proprietary closed-source white-label distribution that includes GPL code is generally not possible. Internal use and SaaS delivery without distribution sit in a gray area under GPL v2 (the AGPL closes the network-use loophole).",
    rights: COMMON_RIGHTS,
    obligations: [
      "Provide complete corresponding source code (including your modifications) when distributing binaries.",
      "License the entire derivative work under GPL v2 and preserve license/copyright notices.",
      "State changes made to the files.",
    ],
    restrictions: [
      "Copyleft: derivative works distributed to others must also be GPL-licensed and source-available.",
      "Cannot combine GPL code into a proprietary distributed product without complying with GPL.",
      "No trademark grant.",
    ],
    attributionRequired: true,
    attributionText: "Keep copyright/license notices and provide the full GPLv2 license and corresponding source offer with any distribution.",
    legal: {
      verdict: "Restrictive",
      score: 38,
      summary:
        "Legal for a rebranded product ONLY if you comply with copyleft: open-source your complete derivative under GPLv2 and provide source to customers. This usually conflicts with a closed proprietary white-label business model.",
      conditions: [
        "Open-source your derivative under GPLv2 if you distribute it.",
        "Provide complete buildable source to recipients.",
        "Preserve notices and document modifications.",
      ],
      limitations: [
        "Closed-source commercial white-label distribution is not permitted.",
        "Combining with proprietary code in one distributed work may trigger copyleft for the whole work.",
      ],
    },
    match: ["gpl-2.0", "gplv2", "gnu general public license v2", "gpl-2.0-only", "gpl-2.0-or-later"],
  },
  {
    spdx: "GPL-3.0",
    displayName: "GNU General Public License v3.0",
    category: "strong-copyleft",
    confidence: "high",
    plainEnglish:
      "GPL v3 is strong copyleft with additional explicit patent grant, anti-tivoization (installation information for user products) and DRM protections. Commercial use and rebranding are allowed, but distribution of the software or derivatives requires releasing the complete corresponding source under GPLv3. A closed-source white-label product that ships GPLv3 code is not permitted. GPLv3 also adds patent-retaliation and compatibility rules.",
    rights: [
      ...COMMON_RIGHTS,
      { label: "Patent grant", allowed: true, note: "Explicit contributor patent license." },
    ],
    obligations: [
      "License the complete derivative under GPLv3 and provide corresponding source on distribution.",
      "Provide Installation Information for User Products where required.",
      "Preserve notices, mark modifications, and include the license text.",
    ],
    restrictions: [
      "Strong copyleft blocks proprietary derivatives that are distributed.",
      "Patent retaliation clause.",
      "Anti-tivoization requirements for consumer devices.",
      "No trademark grant.",
    ],
    attributionRequired: true,
    attributionText: "Include GPLv3 notices, full license text, source offer and (for devices) installation information.",
    legal: {
      verdict: "Restrictive",
      score: 35,
      summary:
        "A rebranded distribution must itself be GPLv3 with full source disclosure. Not suitable for a closed proprietary white-label; may work for an open-core/commercial-support model or internal-only deployment.",
      conditions: [
        "Release your complete derivative source under GPLv3 when distributing.",
        "Comply with patent and installation-information clauses.",
      ],
      limitations: ["Closed-source white-label distribution is prohibited.", "Copyleft reaches combined/linked works in many cases."],
    },
    match: ["gpl-3.0", "gplv3", "gnu general public license v3", "gpl-3.0-only", "gpl-3.0-or-later"],
  },
  {
    spdx: "LGPL-3.0",
    displayName: "GNU Lesser General Public License v3.0",
    category: "weak-copyleft",
    confidence: "high",
    plainEnglish:
      "The LGPL v3 is weak copyleft aimed at libraries. You may link the library from proprietary applications and distribute those applications under your own terms, but modifications to the LGPL-covered library itself must be released under LGPLv3 when distributed, and users must be able to replace the library version (relink). Dynamic linking is the safest compliance path. Rebranding the library itself still triggers source disclosure for your changes.",
    rights: COMMON_RIGHTS,
    obligations: [
      "Release modifications to LGPL-covered files under LGPLv3 with source.",
      "Allow users to relink/replace the LGPL library in your distributed application (provide object files/link mechanism as required).",
      "Preserve notices and provide license text.",
    ],
    restrictions: ["Copyleft applies to library modifications, not normally to the calling application.", "Static linking may trigger additional source/object obligations."],
    attributionRequired: true,
    attributionText: "Provide LGPL notices, license text, and the means for users to relink with a modified library build.",
    legal: {
      verdict: "Conditional",
      score: 62,
      summary:
        "You can build and white-label a proprietary application that USES the LGPL library (prefer dynamic linking), but changes to the library itself must remain LGPL/open. Rebranding the library as your own closed component is not allowed.",
      conditions: ["Keep library modifications open under LGPLv3.", "Support user replacement/relinking of the library.", "Provide attribution and license text."],
      limitations: ["Compliance mechanics (relinkability) add engineering/release overhead.", "Static embedding strengthens obligations."],
    },
    match: ["lgpl-3.0", "lgplv3", "gnu lesser general public license v3", "lgpl-3.0-only", "lgpl-3.0-or-later"],
  },
  {
    spdx: "LGPL-2.1",
    displayName: "GNU Lesser General Public License v2.1",
    category: "weak-copyleft",
    confidence: "high",
    plainEnglish:
      "LGPL v2.1 is the older weak-copyleft library license. Proprietary applications may link against it (dynamic linking is easiest), while modifications to the LGPL library must be shared under LGPL. It has similar relinking/object-code obligations to LGPL v3 without the later patent and anti-tivoization provisions.",
    rights: COMMON_RIGHTS,
    obligations: ["Release library modifications under LGPL 2.1.", "Allow relinking with a modified library; provide required object/source materials."],
    restrictions: ["Copyleft on library changes.", "Static linking carries additional obligations."],
    attributionRequired: true,
    attributionText: "Provide LGPL notices, license text, and the object materials needed for users to relink against a modified library.",
    legal: {
      verdict: "Conditional",
      score: 60,
      summary:
        "A proprietary application may use LGPL-2.1 libraries (dynamic linking is safest), but changes to the library itself must stay LGPL and users must be able to relink. Rebranding the library as a closed component is not permitted.",
      conditions: [
        "Keep modifications to LGPL files open under LGPL-2.1.",
        "Support relinking/replacement of the library in distributed builds.",
        "Preserve copyright and license notices.",
      ],
      limitations: ["Static linking triggers object-code disclosure duties.", "Compliance packaging adds release work."],
    },
    match: ["lgpl-2.1", "lgplv2.1", "gnu lesser general public license v2.1", "lgpl-2.1-only", "lgpl-2.1-or-later"],
  },
  {
    spdx: "AGPL-3.0",
    displayName: "GNU Affero General Public License v3.0",
    category: "network-copyleft",
    confidence: "high",
    plainEnglish:
      "AGPL v3 is the strongest common copyleft for web/SaaS products. It includes all GPLv3 rules PLUS Section 13: if users interact with the modified software over a network, you must offer them the complete corresponding source code (including your modifications) under AGPLv3. Therefore a proprietary white-label SaaS built on AGPL code without open-sourcing the whole derivative is not permitted. This directly affects hosted products and marketplaces.",
    rights: COMMON_RIGHTS,
    obligations: [
      "Open-source the complete derivative (including server-side code and your modifications) under AGPLv3.",
      "Offer source access to all remote network users.",
      "Provide installation information and patent terms as in GPLv3.",
      "Preserve notices and mark changes.",
    ],
    restrictions: [
      "Network use triggers source disclosure — the 'SaaS loophole' is closed.",
      "Strong copyleft can reach code that interacts tightly with the AGPL application.",
      "Cannot be combined into a closed proprietary hosted product.",
    ],
    attributionRequired: true,
    attributionText: "Provide an obvious 'Source code' link in the product UI for network users, plus AGPLv3 license and full corresponding source.",
    legal: {
      verdict: "Restrictive",
      score: 22,
      summary:
        "High risk for a proprietary white-label/SaaS business: offering the software as a hosted service triggers mandatory source disclosure of the entire derivative under AGPLv3. Viable only if you open-source your product, obtain a commercial license from the copyright holder, or replace the AGPL component.",
      conditions: [
        "Open-source your complete hosted derivative and offer source to users, OR",
        "Obtain a separate commercial license from all relevant copyright holders, OR",
        "Replace/remove the AGPL-covered components.",
      ],
      limitations: [
        "Competitors and customers can legally take your modifications.",
        "Dual-licensing may be available from the original author — verify who holds copyright.",
      ],
    },
    match: ["agpl-3.0", "agplv3", "gnu affero", "affero general public license", "agpl-3.0-only", "agpl-3.0-or-later"],
  },
  {
    spdx: "MPL-2.0",
    displayName: "Mozilla Public License 2.0",
    category: "weak-copyleft",
    confidence: "high",
    plainEnglish:
      "MPL 2.0 is a file-level weak copyleft. You may combine MPL-licensed files with proprietary code in the same product and distribute the combined work under your own terms, but modifications to existing MPL files must remain under MPL-2.0 with source available. It includes an explicit patent grant. This makes it more white-label friendly than GPL for products that keep MPL changes isolated to those files.",
    rights: [
      ...COMMON_RIGHTS,
      { label: "Patent grant", allowed: true, note: "Explicit patent license." },
    ],
    obligations: [
      "Publish source for any modifications made to MPL-licensed files (file-level copyleft).",
      "Preserve license/copyright notices and provide the MPL-2.0 license text.",
    ],
    restrictions: ["Copyleft applies at the file level, not to your separate proprietary files.", "No trademark grant."],
    attributionRequired: true,
    attributionText: "Keep MPL notices; provide source for modified MPL files and a link to the MPL-2.0 license.",
    legal: {
      verdict: "Conditional",
      score: 70,
      summary:
        "Workable for white-label products if your proprietary code stays in separate files and any changes to MPL files are published under MPL-2.0. Engineering discipline (file boundaries) and attribution are required.",
      conditions: ["Keep MPL file modifications open.", "Preserve notices and license text.", "Do not use Mozilla/project trademarks."],
      limitations: ["File-level boundary must be maintained; mixing code into MPL files exposes that file."],
    },
    match: ["mpl-2.0", "mozilla public license 2", "mpl 2.0"],
  },
  {
    spdx: "BSL-1.1",
    displayName: "Business Source License 1.1",
    category: "source-available",
    confidence: "high",
    plainEnglish:
      "The Business Source License (BSL, used by HashiCorp and others) is source-available but NOT OSI open source. It typically restricts production/commercial use that competes with the licensor's commercial offering until a specified 'Change Date', after which the code converts to an open-source license (often GPL or Apache). Additional Use Grants define extra allowed uses. White-labeling or offering a competing hosted service is usually prohibited without a commercial license. Read the specific LICENSE text and Change Date for this repository.",
    rights: [
      { label: "Commercial use", allowed: "conditional", note: "Only within the limits of the Additional Use Grant; competing production use is typically restricted." },
      { label: "Modification", allowed: true, note: "Source is visible and modifiable for permitted uses." },
      { label: "Distribution", allowed: "conditional", note: "Distribution is restricted by the license terms." },
      { label: "Private use", allowed: true, note: "Internal evaluation/use is generally allowed." },
    ],
    obligations: [
      "Comply with the defined Licensed Work/Additional Use Grant and Change Date.",
      "Preserve the BSL license text, copyright and attribution.",
      "Respect trademark terms.",
    ],
    restrictions: [
      "Often prohibits offering the software as a commercial hosted/managed/competing service.",
      "Not OSI-approved open source; the default is 'all rights reserved' except explicitly granted uses.",
      "Converts to an open-source license only on the Change Date.",
    ],
    attributionRequired: true,
    legal: {
      verdict: "Restrictive",
      score: 30,
      summary:
        "Do NOT white-label or resell a BSL project as a competing product without a commercial agreement. Permitted internal use and future open-source conversion may still make it useful as a reference or for non-competing internal tools.",
      conditions: ["Read this repo's exact Additional Use Grant and Change Date.", "Obtain a commercial license for restricted uses."],
      limitations: ["Terms are project-specific and must be verified in the LICENSE file.", "The code is not standard open source today."],
    },
    match: ["bsl-1.1", "business source license", "bsl 1.1", "bsl-1.0"],
  },
  {
    spdx: "Elastic-2.0",
    displayName: "Elastic License 2.0",
    category: "source-available",
    confidence: "high",
    plainEnglish:
      "The Elastic License 2.0 is a source-available license (not OSI open source). You may use, copy, modify and distribute the software, but you may not (1) provide it to third parties as a hosted/managed service, (2) circumvent license-key or licensing functionality, or (3) remove licensing/copyright notices. It includes a patent grant. White-label hosted or managed offerings are explicitly restricted; embedding it in an on-prem product may be allowed depending on distribution terms.",
    rights: [
      { label: "Commercial use", allowed: "conditional", note: "Allowed except providing the product as a hosted/managed service to third parties." },
      { label: "Modification", allowed: true, note: "Modification allowed; license-key protections may not be circumvented." },
      { label: "Distribution", allowed: "conditional", note: "Allowed with notices; hosted-service provision is restricted." },
      { label: "Private use", allowed: true, note: "Internal use allowed." },
    ],
    obligations: ["Preserve copyright, LICENSE and licensing notices.", "Do not bypass license-key/feature-gating mechanisms."],
    restrictions: [
      "No managed/hosted service offering of the software to third parties.",
      "No circumvention of license keys or technical protection measures.",
      "No trademark rights.",
    ],
    attributionRequired: true,
    legal: {
      verdict: "Restrictive",
      score: 32,
      summary:
        "White-label SaaS/managed-service resale is expressly prohibited. On-prem embedding for clients may be permissible with notices, but verify the exact terms and seek legal review for a product business.",
      conditions: ["Keep all notices and license mechanisms intact.", "Avoid hosted/managed competition.", "Legal review before commercial rebranding."],
      limitations: ["Source-available, not open source.", "Vendor can change terms in future versions."],
    },
    match: ["elastic-2.0", "elastic license 2.0", "elastic license"],
  },
  {
    spdx: "SSPL-1.0",
    displayName: "Server Side Public License v1",
    category: "source-available",
    confidence: "high",
    plainEnglish:
      "The SSPL is a source-available license created by MongoDB. If you offer the functionality of SSPL-licensed software as a service to third parties, you must release the source code of the entire service stack used to operate it (including management, monitoring, storage and hosting software) under SSPL. It is not recognized as open source by the OSI. Internal use and on-prem client deployments have different obligations than public SaaS.",
    rights: COMMON_RIGHTS,
    obligations: [
      "If offering as a service, release the complete service/operations source under SSPL.",
      "Preserve notices and license text.",
    ],
    restrictions: ["SaaS/service offering triggers broad source disclosure across the operating stack.", "Not OSI open source."],
    attributionRequired: true,
    legal: {
      verdict: "Restrictive",
      score: 20,
      summary:
        "Effectively blocks a proprietary white-label cloud/service business built on SSPL code. Consider Apache-licensed forks/alternatives or commercial licensing (e.g. MongoDB Atlas partnerships).",
      conditions: ["Comply with the service-source disclosure or obtain a commercial license."],
      limitations: ["Broad and ambiguously scoped service-stack clause; legal review essential."],
    },
    match: ["sspl-1.0", "server side public license", "sspl"],
  },
  {
    spdx: "CC-BY-4.0",
    displayName: "Creative Commons Attribution 4.0 International",
    category: "permissive",
    confidence: "high",
    plainEnglish:
      "CC-BY-4.0 is a content/data license (not recommended for software). It permits sharing and adaptation for any purpose, including commercial use and rebranding, provided appropriate credit is given, a link to the license is provided, and changes are indicated. It does not grant patent rights and does not cover trademarks.",
    rights: COMMON_RIGHTS,
    obligations: ["Give appropriate credit, provide a link to CC-BY-4.0, and indicate if changes were made."],
    restrictions: ["No patent rights.", "Trademark rights not affected."],
    attributionRequired: true,
    legal: { ...PERMISSIVE_LEGAL, score: 80, summary: "Freedom to reuse/rebrand content with clear attribution and change labeling; confirm code uses a software license." },
    match: ["cc-by-4.0", "creative commons attribution 4.0", "cc by 4.0"],
  },
  {
    spdx: "CC-BY-SA-4.0",
    displayName: "Creative Commons Attribution-ShareAlike 4.0",
    category: "strong-copyleft",
    confidence: "high",
    plainEnglish:
      "CC-BY-SA-4.0 adds copyleft to CC-BY: adapted material must be distributed under the same CC-BY-SA-4.0 license. Commercial reuse is allowed and attribution/change-notice rules apply. It is a content license, not a software license.",
    rights: COMMON_RIGHTS,
    obligations: ["Attribute and mark changes.", "Share derivatives under CC-BY-SA-4.0."],
    restrictions: ["ShareAlike copyleft on adapted content."],
    attributionRequired: true,
    legal: { ...PERMISSIVE_LEGAL, verdict: "Conditional", score: 48, summary: "Rebranded derivative content must stay under CC-BY-SA; check whether code is separately licensed." },
    match: ["cc-by-sa-4.0", "attribution-sharealike 4.0"],
  },
];

const NO_LICENSE: LicenseAssessment = {
  spdxId: null,
  name: "No LICENSE file detected — all rights reserved",
  category: "proprietary",
  confidence: "high",
  plainEnglish:
    "No open-source license was detected in this repository. Under international copyright law (Berne Convention), the code is therefore 'All rights reserved' by its authors even though the source is publicly visible. Public viewing and GitHub's normal hosting terms do NOT grant permission to reuse, modify, redistribute or white-label the code. You should treat it as proprietary reference material and contact the copyright holder for explicit written permission before using it in a product.",
  rights: [
    { label: "Commercial use", allowed: false, note: "Not granted without a license." },
    { label: "Modification", allowed: false, note: "Modification rights are not granted." },
    { label: "Distribution", allowed: false, note: "Redistribution is not granted." },
    { label: "Private study", allowed: true, note: "Viewing/reading publicly available code is possible, but reuse is not." },
  ],
  obligations: ["Do not copy, redistribute or create derivatives until the authors add a license or grant written permission."],
  restrictions: ["All rights reserved by the copyright holder.", "GitHub Terms allow viewing/forking on GitHub only."],
  attributionRequired: false,
  whiteLabelLegal: {
    verdict: "Unverified",
    score: 8,
    summary:
      "White-label potential is legally blocked today: there is no license granting reuse. Technical quality is irrelevant until legal permission is obtained. Open an issue or contact the owner to request a license or commercial terms.",
    conditions: ["Obtain an explicit open-source or commercial license from the copyright holder."],
    limitations: ["The owner may add a license later; re-scan to detect it.", "Contributors may hold copyright too, which can complicate licensing."],
  },
  evidence: [],
};

const UNKNOWN: LicenseAssessment = {
  spdxId: null,
  name: "License could not be confidently identified",
  category: "unknown",
  confidence: "low",
  plainEnglish:
    "A license signal exists but RepoIntel could not classify it automatically. Read the LICENSE/COPYING file and the README 'License' section carefully. Custom or uncommon licenses may impose commercial, attribution or redistribution conditions. Do not assume it is open source.",
  rights: [
    { label: "Commercial use", allowed: "conditional", note: "Requires manual review of the actual license text." },
    { label: "Modification", allowed: "conditional", note: "Verify permitted modifications." },
    { label: "Distribution", allowed: "conditional", note: "Verify redistribution terms." },
  ],
  obligations: ["Manually review the full license text before commercial or white-label use."],
  restrictions: ["Terms are unverified by automated scanning."],
  attributionRequired: true,
  whiteLabelLegal: {
    verdict: "Unverified",
    score: 35,
    summary: "Legal white-label potential cannot be scored reliably. Manual legal review of the LICENSE text is required before product use.",
    conditions: ["Identify and read the exact license.", "Confirm commercial use, modification and rebranding rights in writing if possible."],
    limitations: ["Automated detection could not classify the terms."],
  },
  evidence: [],
};

function normalize(value: string | null | undefined): string {
  return (value ?? "").toLowerCase().trim();
}

function findCatalogEntry(...candidates: Array<string | null | undefined>): LicenseCatalogEntry | null {
  const normalized = candidates.map(normalize).filter(Boolean);
  for (const entry of CATALOG) {
    for (const candidate of normalized) {
      if (entry.match.includes(candidate)) return entry;
      // Handle SPDX expressions like "Apache-2.0" with suffixes / "MIT OR ..."
      const bare = candidate.replace(/\s+license$/, "").trim();
      if (entry.match.includes(bare)) return entry;
    }
  }
  // Substring signatures in raw license text
  const blob = normalized.join("\n");
  const signatures: Array<[RegExp, string]> = [
    [/permission is hereby granted, free of charge/, "MIT"],
    [/licensed under the apache license, version 2\.0/, "Apache-2.0"],
    [/gnu affero general public license\s+version 3/, "AGPL-3.0"],
    [/gnu general public license\s+version 3/, "GPL-3.0"],
    [/gnu lesser general public license\s+version 3/, "LGPL-3.0"],
    [/gnu general public license\s+version 2/, "GPL-2.0"],
    [/mozilla public license,? version 2\.0/, "MPL-2.0"],
    [/redistribution and use in source and binary forms/, "BSD-3-Clause"],
    [/business source license/, "BSL-1.1"],
    [/elastic license 2\.0/, "Elastic-2.0"],
    [/server side public license/, "SSPL-1.0"],
    [/this is free and unencumbered software/, "Unlicense"],
    [/creative commons zero/, "CC0-1.0"],
  ];
  for (const [re, spdx] of signatures) {
    if (re.test(blob)) return CATALOG.find((e) => e.spdx === spdx) ?? null;
  }
  return null;
}

function findLicenseFile(files: EvidenceFile[], tree: TreeNode | null): EvidenceFile | null {
  const fromEvidence = files.find((f) => f.kind === "license");
  if (fromEvidence) return fromEvidence;
  const walk = (node: TreeNode | null | undefined): string | null => {
    if (!node) return null;
    if (node.type === "file" && /(^|\/)(licen[cs]e|copying)(\.[\w-]+)?$/i.test(node.path)) return node.path;
    for (const child of node.children ?? []) {
      const found = walk(child);
      if (found) return found;
    }
    return null;
  };
  const path = walk(tree);
  if (path) return files.find((f) => f.path === path) ?? null;
  return null;
}

export function assessLicense(input: {
  metaLicense: { key: string | null; name: string | null; spdxId: string | null } | null;
  files: EvidenceFile[];
  tree: TreeNode | null;
  owner: string;
  repo: string;
  defaultBranch: string | null;
}): LicenseAssessment {
  const { metaLicense, files, tree, owner, repo, defaultBranch } = input;
  const licenseFile = findLicenseFile(files, tree);
  const readme = files.find((f) => f.kind === "readme");

  const readmeLicenseSection = (() => {
    if (!readme) return "";
    const match = readme.content.match(/#{1,3}\s*(?:📜\s*)?license[\s\S]{0,1400}/i);
    return match ? match[0] : "";
  })();

  const entry = findCatalogEntry(
    metaLicense?.spdxId,
    metaLicense?.key,
    metaLicense?.name,
    licenseFile?.content.slice(0, 6000),
    readmeLicenseSection,
  );

  const evidence: EvidenceRef[] = [];
  if (metaLicense?.spdxId || metaLicense?.name) {
    evidence.push({
      path: "GitHub repository metadata (license API)",
      excerpt: `${metaLicense.spdxId ?? metaLicense.key ?? ""} ${metaLicense.name ?? ""}`.trim(),
      url: `https://github.com/${owner}/${repo}`,
    });
  }
  if (licenseFile) {
    evidence.push({
      path: licenseFile.path,
      excerpt: licenseFile.content.slice(0, 280).replace(/\s+/g, " ").trim(),
      url: githubBlobUrl(owner, repo, defaultBranch, licenseFile.path),
    });
  }

  const hasLicensePath = (() => {
    const walk = (node: TreeNode | null | undefined): boolean => {
      if (!node) return false;
      if (node.type === "file" && /(^|\/)(licen[cs]e|copying)(\.[\w-]+)?$/i.test(node.path)) return true;
      return (node.children ?? []).some(walk);
    };
    return walk(tree);
  })();

  if (!entry) {
    if (!metaLicense && !hasLicensePath) {
      return { ...NO_LICENSE, evidence };
    }
    return { ...UNKNOWN, evidence };
  }

  const result: LicenseAssessment = {
    spdxId: entry.spdx,
    name: entry.displayName,
    category: entry.category,
    confidence: entry.confidence,
    plainEnglish: entry.plainEnglish,
    rights: entry.rights.map((r) => ({ ...r })),
    obligations: [...entry.obligations],
    restrictions: [...entry.restrictions],
    attributionRequired: entry.attributionRequired,
    attributionText: entry.attributionText,
    whiteLabelLegal: {
      ...entry.legal,
      conditions: [...entry.legal.conditions],
      limitations: [...entry.legal.limitations],
    },
    evidence,
  };

  // If GitHub says NOASSERTION but the LICENSE text was recognized, prefer the text match.
  if (metaLicense?.key === "other" && entry.confidence === "high") {
    result.confidence = "high";
  }

  // Extra condition surfaced from an actual NOTICE / TRADEMARK file.
  const notice = files.find((f) => /(^|\/)NOTICE(\.[\w-]+)?$/i.test(f.path));
  if (notice && !result.obligations.some((o) => /NOTICE/i.test(o))) {
    result.obligations.push("Retain the project's NOTICE file attribution in your distributed product.");
    result.whiteLabelLegal.conditions.push("Carry the NOTICE file contents into your product's attribution screen.");
    result.evidence.push({
      path: notice.path,
      excerpt: notice.content.slice(0, 240).replace(/\s+/g, " ").trim(),
      url: githubBlobUrl(owner, repo, defaultBranch, notice.path),
    });
  }
  const trademark = files.find((f) => /(^|\/)TRADEMARK/i.test(f.path));
  if (trademark) {
    result.restrictions.push("A TRADEMARK file exists — review brand/naming restrictions before rebranding.");
    result.whiteLabelLegal.limitations.push("The repository contains a TRADEMARK policy; original branding may be legally protected.");
    result.evidence.push({ path: trademark.path, url: githubBlobUrl(owner, repo, defaultBranch, trademark.path) });
  }

  return result;
}
