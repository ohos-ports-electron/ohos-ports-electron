import { PrintOptions } from "./print";
export interface OhosPrinter {
    deviceId: string;
    name: string;
    paperSizes: string[];
}
export interface OhosPrintBridge {
    printFile(fd: number, options: PrintOptions): {
        unsupportedOptions?: string[];
    };
    listPrinters(): OhosPrinter[];
    getDefaultPrinter(): OhosPrinter | null;
}
export default function loadOhosPrintBridge(): OhosPrintBridge;
