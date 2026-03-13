import { useEffect, useState } from "react";

/**
 * Gets bounding boxes for an element. This is implemented for you
 */
export function getElementBounds(elem: HTMLElement) {
  const bounds = elem.getBoundingClientRect();
  const top = bounds.top + window.scrollY;
  const left = bounds.left + window.scrollX;

  return {
    x: left,
    y: top,
    top,
    left,
    width: bounds.width,
    height: bounds.height,
  };
}

/**
 * **TBD:** Implement a function that checks if a point is inside an element
 */
export function isPointInsideElement(
  coordinate: { x: number; y: number },
  element: HTMLElement
): boolean {
  const { top, left, width, height } = getElementBounds(element);
  const right = left + width;
  const bottom = top + height;

  const { x, y } = coordinate;

  const isInsideHorizontally = x >= left && x <= right;
  const isInsideVertically = y >= top && y <= bottom;

  return isInsideHorizontally && isInsideVertically
}

/**
 * **TBD:** Implement a function that returns the height of the first line of text in an element
 * We will later use this to size the HTML element that contains the hover player
 */
export function getLineHeightOfFirstLine(element: HTMLElement): number {
   // A logica: pega o primeiro no de texto, olha o computed style do pai dele, 
   // e extrai a line-height em px. Se for "normal" (parseFloat retorna NaN), cai pro fallback com Range.
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const firstTextNode = walker.nextNode();
  if (!firstTextNode || !firstTextNode.parentElement) return 0;
  
  const style = window.getComputedStyle(firstTextNode.parentElement);
  const lineHeight = parseFloat(style.lineHeight);

  if(!isNaN(lineHeight)) return lineHeight;
  
  // Fallback to "normal": measure with Range
  const range = document.createRange();
  range.setStart(firstTextNode, 0);
  range.setEnd(firstTextNode, 1);

  return range.getBoundingClientRect().height;
}

export type HoveredElementInfo = {
  element: HTMLElement;
  top: number;
  left: number;
  heightOfFirstLine: number;
};

/**
 * **TBD:** Implement a React hook to be used to help to render hover player
 * Return the absolute coordinates on where to render the hover player
 * Returns null when there is no active hovered paragraph
 * Note: If using global event listeners, attach them window instead of document to ensure tests pass
 */
export function useHoveredParagraphCoordinate(
  parsedElements: HTMLElement[]
): HoveredElementInfo | null {
  const [hovered, setHovered] = useState<HoveredElementInfo | null>(null)

  useEffect(() => {
    
    const handler = (e: MouseEvent) => {
      const coordinate = {
      x: e.clientX + window.scrollX,
      y: e.clientY + window.scrollY,
    }
  
      for(const p of parsedElements) {
        const isInsideElement = isPointInsideElement(coordinate, p)
        if(isInsideElement) {
          const bounds = getElementBounds(p);
  
          setHovered({
            element: p,
            top: bounds.top,
            left: bounds.left,
            heightOfFirstLine: getLineHeightOfFirstLine(p),
          });
        }
      }
    }

    window.addEventListener('mousemove', handler);
    return () => window.removeEventListener('mousemove', handler)
  }, [parsedElements]);

  return hovered;
}
