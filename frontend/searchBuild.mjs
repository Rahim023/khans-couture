import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { origin, pages, metadata, headTags } from "./src/search.mjs";

const escape = s=>s.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;");
export async function publishSearch(dir) {
  const shell=await readFile(join(dir,"index.html"),"utf8");
  const save=(file,body)=>writeFile(join(dir,file),body);
  await save("app-shell.html",shell);
  for (const [path,[label,description]] of Object.entries(pages)) {
    const data=metadata(path);
    const head=headTags(data).map(([tag,attrs,body])=>{
      const attributes=Object.entries(attrs).map(([k,v])=>k+'="'+escape(v)+'"').join(" ");
      return "<"+tag+" data-kc-search "+attributes+">"+(body ? body+"</script>" : "");
    }).join("\n");
    const links=Object.keys(pages).map(url=>'<a href="'+url+'">'+escape(pages[url][0])+'</a>').join(" · ");
    const verification = path === "/" ? '<meta name="google-site-verification" content="AUT9_GVXmjpabrrCIBwi31TsXkTIC31_D4lwUm-vBZs" />' : "";
    const html=shell.replace(/<title>.*?<\/title>/,"<title>"+escape(data.title)+"</title>\n"+head+verification)
      .replace('<div id="root"></div>', '<div id="root"><noscript><h1>'+escape(label)+'</h1><p>'+escape(description)+'</p><nav>'+links+'</nav></noscript></div>');
    await save((path==="/"?"index":path.slice(1))+".html",html);
  }
  const urls=Object.keys(pages).map(path=>"<url><loc>"+origin+path+"</loc></url>").join("\n");
  await save("sitemap.xml",'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls+'\n</urlset>');
  await save("robots.txt","User-agent: *\nAllow: /\nSitemap: "+origin+"/sitemap.xml\nSitemap: "+origin+"/product-sitemap.xml\n");
}
