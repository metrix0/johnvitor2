"""Regenerate the two public, single-column CVs with Python and reportlab."""
import json
from pathlib import Path
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit

here=Path(__file__).resolve().parent
data=json.loads((here/'src/content.json').read_text(encoding='utf8'))
w,h=A4

def build(locale,cv):
    en=locale=='en'
    out=here.parent/('cven.pdf' if en else 'cvbr.pdf')
    pdf=Canvas(str(out),pagesize=A4, invariant=True, lang='en' if en else 'pt-BR')
    pdf.setTitle('João Almeida | '+cv['role'])
    pdf.setAuthor('João Almeida')
    ink='#211710'
    accent='#854F22'
    muted='#514A44'
    left=40
    right=w-left
    y=h-51

    def draw(text,x,yy,size=11.25,bold=False,color=ink):
        pdf.setFont('Helvetica-Bold' if bold else 'Helvetica',size)
        pdf.setFillColor(color)
        pdf.drawString(x,yy,text)

    def para(text,indent=0):
        nonlocal y
        for line in simpleSplit(text,'Helvetica',11.25,w-2*left-indent):
            draw(line,left+indent,y)
            y-=14.6
        y-=3

    def section(title):
        nonlocal y
        y-=9
        draw(title.upper(),left,y,11,True,accent)
        pdf.setStrokeColor('#D5C8BB')
        pdf.setLineWidth(.65)
        pdf.line(left,y-6,right,y-6)
        y-=21

    draw('João Almeida',left,y,26,True)
    y-=23
    draw(cv['role'],left,y,14,True,accent)
    y-=19
    draw(cv['country']+'   /   '+cv['languages']+'   /   '+cv['availability'],left,y,10.4,False,muted)
    y-=18
    x=left
    for label,link in [('ctt@johnvitor.com','mailto:ctt@johnvitor.com'),('johnvitor.com','https://johnvitor.com/'+('en' if en else '')),('linkedin.com/in/john-vitor','https://www.linkedin.com/in/john-vitor/'),('github.com/metrix0','https://github.com/metrix0')]:
        draw(label,x,y,10,False,accent)
        length=pdf.stringWidth(label,'Helvetica',10)
        pdf.linkURL(link,(x,y-2,x+length,y+11),relative=0)
        x+=length+17
    y-=16
    section('Profile' if en else 'Perfil')
    para(' '.join([cv['proof'], cv['intro']]))
    section('Experience' if en else 'Experiência profissional')
    for company,role,dates,items in cv['jobs']:
        draw(company+'  /  '+role,left,y,11.3,True)
        draw(dates,right-pdf.stringWidth(dates,'Helvetica',10.4),y,10.4,False,muted)
        y-=18
        for item in items:
            draw('-',left,y)
            para(item,11)
        y-=5
    section('Technical skills' if en else 'Competências técnicas')
    for name,skills in cv['skills']:
        draw(name,left,y,10.4,True)
        para(skills,139)
    section('Education' if en else 'Formação')
    for name,degree in cv['education']:
        draw(name,left,y,10.6,True)
        y-=16
        para(degree)
        y-=4
    print(locale,'Remaining margin',y)
    if y<14:
        raise ValueError('CV overflow')
    pdf.showPage()
    pdf.save()

for locale,cv in data.items():
    build(locale,cv)
