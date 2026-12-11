// Verhindert, dass Server-Module versehentlich in Client-Bundles der Server-Version landen.
// In der Browser-Version (MP_STATIC=1) wird dieses Modul bewusst durch eine leere Datei ersetzt.
import "server-only";
