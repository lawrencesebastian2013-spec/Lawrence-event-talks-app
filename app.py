import os
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template, request
import time

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
cache = {
    "data": None,
    "last_updated": 0
}
CACHE_DURATION = 300  # 5 minutes cache

def parse_feed(xml_content):
    root = ET.fromstring(xml_content)
    # Namespace handling for Atom
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    for entry in root.findall('atom:entry', ns):
        title_elem = entry.find('atom:title', ns)
        date_str = title_elem.text if title_elem is not None else "Unknown Date"
        
        updated_elem = entry.find('atom:updated', ns)
        updated_str = updated_elem.text if updated_elem is not None else ""
        
        link_elem = entry.find('atom:link', ns)
        link = link_elem.attrib.get('href') if link_elem is not None else ""
        
        content_elem = entry.find('atom:content', ns)
        content_html = content_elem.text if content_elem is not None else ""
        
        # Parse the HTML content and split into individual updates
        soup = BeautifulSoup(content_html, 'html.parser')
        updates = []
        current_update = None
        item_index = 0
        
        # Iterate through elements to separate by <h3>
        for child in soup.children:
            if child.name == 'h3':
                if current_update:
                    updates.append(current_update)
                    item_index += 1
                current_update = {
                    'id': f"{date_str.replace(' ', '_').replace(',', '')}_{item_index}",
                    'type': child.get_text(strip=True),
                    'description_html': '',
                    'description_text': ''
                }
            elif child.name in ['p', 'ul', 'ol', 'div', 'span']:
                if current_update:
                    # Clean up links to make sure they open in a new tab
                    for a in child.find_all('a'):
                        a['target'] = '_blank'
                        a['rel'] = 'noopener noreferrer'
                    current_update['description_html'] += str(child)
                    current_update['description_text'] += child.get_text(strip=True) + ' '
        
        if current_update:
            updates.append(current_update)
            
        # If no updates were found (e.g., no <h3> tags), treat the entire content as one update
        if not updates and content_html.strip():
            # Clean up links in whole block
            for a in soup.find_all('a'):
                a['target'] = '_blank'
                a['rel'] = 'noopener noreferrer'
            updates.append({
                'id': f"{date_str.replace(' ', '_').replace(',', '')}_0",
                'type': 'Update',
                'description_html': str(soup),
                'description_text': soup.get_text(strip=True)
            })
            
        entries.append({
            'date': date_str,
            'updated': updated_str,
            'link': link,
            'updates': updates
        })
        
    return entries

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    now = time.time()
    
    if force_refresh or not cache["data"] or (now - cache["last_updated"]) > CACHE_DURATION:
        try:
            response = requests.get(FEED_URL, timeout=10)
            response.raise_for_status()
            cache["data"] = parse_feed(response.content)
            cache["last_updated"] = now
        except Exception as e:
            # If fetch fails and we have cached data, fallback to it
            if cache["data"]:
                return jsonify({
                    "releases": cache["data"],
                    "error": f"Failed to fetch live data: {str(e)}. Showing cached data.",
                    "cached_time": cache["last_updated"]
                })
            return jsonify({"error": f"Failed to fetch feed: {str(e)}"}), 500
            
    return jsonify({
        "releases": cache["data"],
        "cached_time": cache["last_updated"]
    })

if __name__ == '__main__':
    app.run(debug=True, port=5000)
