namespace QrUbicaciones;

public static class Medidas
{
    public const int Columnas = 2;
    public const int Filas = 4;
    public const int AnchoPagina = 11906;
    public const int AltoPagina = 16838;
    public const int Margen = 567;
    public const int AnchoCelda = (AnchoPagina - 2 * Margen) / Columnas;
    public const int AltoCelda = (AltoPagina - 2 * Margen) / Filas - 6;
    public const long LadoQrEmu = 1872000;
}
