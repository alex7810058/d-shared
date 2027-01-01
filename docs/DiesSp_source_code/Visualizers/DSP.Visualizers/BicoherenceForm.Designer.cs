namespace DSP.Visualizers
{
    partial class BicoherenceForm
    {
        /// <summary>
        /// Required designer variable.
        /// </summary>
        private System.ComponentModel.IContainer components = null;

        /// <summary>
        /// Clean up any resources being used.
        /// </summary>
        /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
        protected override void Dispose(bool disposing)
        {
            if (disposing && (components != null))
            {
                components.Dispose();
            }
            base.Dispose(disposing);
        }

        #region Windows Form Designer generated code

        /// <summary>
        /// Required method for Designer support - do not modify
        /// the contents of this method with the code editor.
        /// </summary>
        private void InitializeComponent()
        {
      this.components = new System.ComponentModel.Container();
      System.ComponentModel.ComponentResourceManager resources = new System.ComponentModel.ComponentResourceManager(typeof(BicoherenceForm));
      System.Windows.Forms.Label labelMaxLength;
      this.biSpectrumAnalyzer = new Dew.Signal.TBiSpectrumAnalyzer(this.components);
      this.signalRead = new Dew.Signal.TSignalRead(this.components);
      this.toolRotate = new Steema.TeeChart.Tools.Rotate();
      this.panelCustomize = new System.Windows.Forms.Panel();
      this.btOptions = new System.Windows.Forms.Button();
      this.numMaxLength = new System.Windows.Forms.NumericUpDown();
      this.btOrtogonal = new System.Windows.Forms.Button();
      this.chbShowBorders = new System.Windows.Forms.CheckBox();
      this.editorChartSettings = new Steema.TeeChart.Editor(this.components);
      labelMaxLength = new System.Windows.Forms.Label();
      this.panelMain.SuspendLayout();
      this.panelAcsSeriesList.SuspendLayout();
      this.panelMarkerPoints.SuspendLayout();
      this.panelCustomize.SuspendLayout();
      ((System.ComponentModel.ISupportInitialize)(this.numMaxLength)).BeginInit();
      this.SuspendLayout();
      // 
      // labelTitle
      // 
      this.labelTitle.Size = new System.Drawing.Size(71, 15);
      this.labelTitle.Text = "Биспектры";
      // 
      // chart
      // 
      // 
      // 
      // 
      this.chart.Aspect.Chart3DPercent = 75;
      this.chart.Aspect.Elevation = 340;
      this.chart.Aspect.ElevationFloat = 340D;
      this.chart.Aspect.OrthoAngle = 60;
      this.chart.Aspect.Perspective = 50;
      this.chart.Aspect.Rotation = 330;
      this.chart.Aspect.RotationFloat = 330D;
      this.chart.Aspect.View3D = false;
      this.chart.Aspect.ZOffset = 0D;
      this.chart.Aspect.Zoom = 90;
      this.chart.Aspect.ZoomFloat = 90D;
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.Bottom.AxisPen.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Axes.Bottom.AxisPen.Width = 1;
      // 
      // 
      // 
      this.chart.Axes.Bottom.Grid.Color = System.Drawing.Color.FromArgb(((int)(((byte)(128)))), ((int)(((byte)(128)))), ((int)(((byte)(128)))));
      this.chart.Axes.Bottom.Grid.Style = System.Drawing.Drawing2D.DashStyle.Solid;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.Bottom.Labels.Font.Name = "Arial";
      this.chart.Axes.Bottom.Labels.Font.Size = 10;
      this.chart.Axes.Bottom.Labels.Font.SizeFloat = 10F;
      this.chart.Axes.Bottom.MaximumOffset = 10;
      this.chart.Axes.Bottom.MinimumOffset = 10;
      // 
      // 
      // 
      this.chart.Axes.Bottom.MinorTicks.Visible = false;
      // 
      // 
      // 
      this.chart.Axes.Bottom.Ticks.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Axes.Bottom.Ticks.Length = 2;
      // 
      // 
      // 
      this.chart.Axes.Bottom.TicksInner.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      // 
      // 
      // 
      this.chart.Axes.Bottom.Title.Caption = "Время [мс]";
      // 
      // 
      // 
      this.chart.Axes.Bottom.Title.Font.Name = "Arial";
      this.chart.Axes.Bottom.Title.Lines = new string[] {
        "Время [мс]"};
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.Depth.AxisPen.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Axes.Depth.AxisPen.Width = 1;
      // 
      // 
      // 
      this.chart.Axes.Depth.Grid.Color = System.Drawing.Color.FromArgb(((int)(((byte)(128)))), ((int)(((byte)(128)))), ((int)(((byte)(128)))));
      this.chart.Axes.Depth.Grid.Style = System.Drawing.Drawing2D.DashStyle.Solid;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.Depth.Labels.Font.Name = "Arial";
      this.chart.Axes.Depth.Labels.Font.Size = 10;
      this.chart.Axes.Depth.Labels.Font.SizeFloat = 10F;
      // 
      // 
      // 
      this.chart.Axes.Depth.MinorTicks.Visible = false;
      // 
      // 
      // 
      this.chart.Axes.Depth.Ticks.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Axes.Depth.Ticks.Length = 2;
      // 
      // 
      // 
      this.chart.Axes.Depth.TicksInner.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      // 
      // 
      // 
      this.chart.Axes.Depth.Title.Caption = "Частота [Гц]";
      // 
      // 
      // 
      this.chart.Axes.Depth.Title.Font.Name = "Arial";
      this.chart.Axes.Depth.Title.Lines = new string[] {
        "Частота [Гц]"};
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.DepthTop.AxisPen.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Axes.DepthTop.AxisPen.Width = 1;
      // 
      // 
      // 
      this.chart.Axes.DepthTop.Grid.Color = System.Drawing.Color.FromArgb(((int)(((byte)(128)))), ((int)(((byte)(128)))), ((int)(((byte)(128)))));
      this.chart.Axes.DepthTop.Grid.Style = System.Drawing.Drawing2D.DashStyle.Solid;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.DepthTop.Labels.Font.Name = "Arial";
      this.chart.Axes.DepthTop.Labels.Font.Size = 10;
      this.chart.Axes.DepthTop.Labels.Font.SizeFloat = 10F;
      // 
      // 
      // 
      this.chart.Axes.DepthTop.MinorTicks.Visible = false;
      // 
      // 
      // 
      this.chart.Axes.DepthTop.Ticks.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Axes.DepthTop.Ticks.Length = 2;
      // 
      // 
      // 
      this.chart.Axes.DepthTop.TicksInner.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.DepthTop.Title.Font.Name = "Arial";
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.Left.AxisPen.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Axes.Left.AxisPen.Width = 1;
      // 
      // 
      // 
      this.chart.Axes.Left.Grid.Color = System.Drawing.Color.FromArgb(((int)(((byte)(128)))), ((int)(((byte)(128)))), ((int)(((byte)(128)))));
      this.chart.Axes.Left.Grid.Style = System.Drawing.Drawing2D.DashStyle.Solid;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.Left.Labels.Font.Name = "Arial";
      this.chart.Axes.Left.Labels.Font.Size = 10;
      this.chart.Axes.Left.Labels.Font.SizeFloat = 10F;
      this.chart.Axes.Left.Labels.ValueFormat = "#,##0.#####";
      this.chart.Axes.Left.MaximumOffset = 10;
      this.chart.Axes.Left.MinimumOffset = 10;
      // 
      // 
      // 
      this.chart.Axes.Left.MinorTicks.Visible = false;
      // 
      // 
      // 
      this.chart.Axes.Left.Ticks.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Axes.Left.Ticks.Length = 2;
      // 
      // 
      // 
      this.chart.Axes.Left.TicksInner.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      // 
      // 
      // 
      this.chart.Axes.Left.Title.Caption = "Биспектры";
      // 
      // 
      // 
      this.chart.Axes.Left.Title.Font.Name = "Arial";
      this.chart.Axes.Left.Title.Lines = new string[] {
        "Биспектры"};
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.Right.AxisPen.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Axes.Right.AxisPen.Width = 1;
      // 
      // 
      // 
      this.chart.Axes.Right.Grid.Color = System.Drawing.Color.FromArgb(((int)(((byte)(128)))), ((int)(((byte)(128)))), ((int)(((byte)(128)))));
      this.chart.Axes.Right.Grid.Style = System.Drawing.Drawing2D.DashStyle.Solid;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.Right.Labels.Font.Name = "Arial";
      this.chart.Axes.Right.Labels.Font.Size = 10;
      this.chart.Axes.Right.Labels.Font.SizeFloat = 10F;
      // 
      // 
      // 
      this.chart.Axes.Right.MinorTicks.Visible = false;
      // 
      // 
      // 
      this.chart.Axes.Right.Ticks.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Axes.Right.Ticks.Length = 2;
      // 
      // 
      // 
      this.chart.Axes.Right.TicksInner.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.Right.Title.Font.Name = "Arial";
      this.chart.Axes.Right.Visible = false;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.Top.AxisPen.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Axes.Top.AxisPen.Width = 1;
      // 
      // 
      // 
      this.chart.Axes.Top.Grid.Color = System.Drawing.Color.FromArgb(((int)(((byte)(128)))), ((int)(((byte)(128)))), ((int)(((byte)(128)))));
      this.chart.Axes.Top.Grid.Style = System.Drawing.Drawing2D.DashStyle.Solid;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.Top.Labels.Font.Name = "Arial";
      this.chart.Axes.Top.Labels.Font.Size = 10;
      this.chart.Axes.Top.Labels.Font.SizeFloat = 10F;
      // 
      // 
      // 
      this.chart.Axes.Top.MinorTicks.Visible = false;
      // 
      // 
      // 
      this.chart.Axes.Top.Ticks.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Axes.Top.Ticks.Length = 2;
      // 
      // 
      // 
      this.chart.Axes.Top.TicksInner.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.Top.Title.Font.Name = "Arial";
      this.chart.Axes.Top.Visible = false;
      // 
      // 
      // 
      this.chart.Header.AdjustFrame = false;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Header.Brush.Gradient.EndColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(0)))));
      this.chart.Header.Brush.Gradient.MiddleColor = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Header.Brush.Gradient.SigmaFocus = 0F;
      this.chart.Header.Brush.Gradient.SigmaScale = 0F;
      this.chart.Header.Brush.Gradient.StartColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      this.chart.Header.Brush.Visible = false;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Header.Font.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Header.Font.Name = "Arial";
      this.chart.Header.Font.Size = 10;
      this.chart.Header.Font.SizeFloat = 10F;
      this.chart.Header.Lines = new string[] {
        ""};
      // 
      // 
      // 
      this.chart.Header.Pen.Visible = false;
      this.chart.Header.Transparent = false;
      this.chart.Header.Visible = false;
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Legend.Brush.Gradient.EndColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(0)))));
      this.chart.Legend.Brush.Gradient.MiddleColor = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Legend.Brush.Gradient.SigmaFocus = 0F;
      this.chart.Legend.Brush.Gradient.SigmaScale = 0F;
      this.chart.Legend.Brush.Gradient.StartColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      // 
      // 
      // 
      this.chart.Legend.DividingLines.Visible = true;
      // 
      // 
      // 
      this.chart.Legend.Font.Name = "Arial";
      this.chart.Legend.Font.Size = 10;
      this.chart.Legend.Font.SizeFloat = 10F;
      this.chart.Legend.LegendStyle = Steema.TeeChart.LegendStyles.Series;
      this.chart.Legend.MaxNumRows = 8;
      // 
      // 
      // 
      this.chart.Legend.Shadow.Visible = false;
      // 
      // 
      // 
      this.chart.Legend.Symbol.Visible = false;
      this.chart.Legend.Visible = false;
      this.chart.Location = new System.Drawing.Point(0, 58);
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Panel.Bevel.Outer = Steema.TeeChart.Drawing.BevelStyles.None;
      // 
      // 
      // 
      this.chart.Panel.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(240)))), ((int)(((byte)(240)))), ((int)(((byte)(240)))));
      this.chart.Panel.Brush.Solid = false;
      this.chart.Panel.MarginBottom = 10D;
      this.chart.Panel.MarginLeft = 10D;
      this.chart.Panel.MarginRight = 10D;
      this.chart.Panel.MarginTop = 10D;
      this.chart.Panel.MarginUnits = Steema.TeeChart.PanelMarginUnits.Pixels;
      // 
      // 
      // 
      this.chart.Panel.Pen.Visible = true;
      this.chart.Panel.Pen.Width = 0;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Panel.Shadow.Brush.Visible = false;
      this.chart.Size = new System.Drawing.Size(767, 304);
      this.chart.TabIndex = 11;
      this.chart.Tools.Add(this.toolRotate);
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Walls.Back.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      // 
      // 
      // 
      this.chart.Walls.Back.Brush.Gradient.EndColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(0)))));
      this.chart.Walls.Back.Brush.Gradient.MiddleColor = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Walls.Back.Brush.Gradient.SigmaFocus = 0F;
      this.chart.Walls.Back.Brush.Gradient.SigmaScale = 0F;
      this.chart.Walls.Back.Brush.Gradient.StartColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      this.chart.Walls.Back.Brush.Gradient.Visible = false;
      this.chart.Walls.Back.Brush.Visible = false;
      // 
      // 
      // 
      this.chart.Walls.Back.Pen.Visible = false;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Walls.Bottom.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(169)))), ((int)(((byte)(169)))), ((int)(((byte)(169)))));
      // 
      // 
      // 
      this.chart.Walls.Bottom.Brush.Gradient.EndColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(0)))));
      this.chart.Walls.Bottom.Brush.Gradient.MiddleColor = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Walls.Bottom.Brush.Gradient.SigmaFocus = 0F;
      this.chart.Walls.Bottom.Brush.Gradient.SigmaScale = 0F;
      this.chart.Walls.Bottom.Brush.Gradient.StartColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      this.chart.Walls.Bottom.Visible = false;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Walls.Left.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(192)))), ((int)(((byte)(192)))), ((int)(((byte)(192)))));
      // 
      // 
      // 
      this.chart.Walls.Left.Brush.Gradient.EndColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(0)))));
      this.chart.Walls.Left.Brush.Gradient.MiddleColor = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Walls.Left.Brush.Gradient.SigmaFocus = 0F;
      this.chart.Walls.Left.Brush.Gradient.SigmaScale = 0F;
      this.chart.Walls.Left.Brush.Gradient.StartColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      this.chart.Walls.Left.Visible = false;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Walls.Right.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(192)))), ((int)(((byte)(192)))), ((int)(((byte)(192)))));
      // 
      // 
      // 
      this.chart.Walls.Right.Brush.Gradient.EndColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(0)))));
      this.chart.Walls.Right.Brush.Gradient.MiddleColor = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chart.Walls.Right.Brush.Gradient.SigmaFocus = 0F;
      this.chart.Walls.Right.Brush.Gradient.SigmaScale = 0F;
      this.chart.Walls.Right.Brush.Gradient.StartColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Zoom.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(68)))), ((int)(((byte)(102)))), ((int)(((byte)(163)))));
      this.chart.Zoom.Brush.Visible = false;
      // 
      // 
      // 
      this.chart.Zoom.Pen.Style = System.Drawing.Drawing2D.DashStyle.Dash;
      // 
      // cursorMouse
      // 
      // 
      // 
      // 
      this.cursorMouse.Pen.Color = System.Drawing.Color.Red;
      this.cursorMouse.Pen.Width = 2;
      // 
      // panelMain
      // 
      this.panelMain.Controls.Add(this.panelCustomize);
      this.panelMain.Size = new System.Drawing.Size(767, 362);
      this.panelMain.Controls.SetChildIndex(this.panelAcsSeriesList, 0);
      this.panelMain.Controls.SetChildIndex(this.panelMarkerPoints, 0);
      this.panelMain.Controls.SetChildIndex(this.chart, 0);
      this.panelMain.Controls.SetChildIndex(this.panelCustomize, 0);
      // 
      // chbSettings
      // 
      this.chbSettings.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.chbSettings.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.chbSettings.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.toolTip.SetToolTip(this.chbSettings, "Панель инструментов");
      this.chbSettings.Click += new System.EventHandler(this.btSettings_Click);
      // 
      // cursorFixed
      // 
      // 
      // 
      // 
      this.cursorFixed.Pen.Style = System.Drawing.Drawing2D.DashStyle.Dash;
      // 
      // panelAcsSeriesList
      // 
      this.panelAcsSeriesList.Location = new System.Drawing.Point(474, 441);
      // 
      // imgColors
      // 
      this.imgColors.ImageStream = ((System.Windows.Forms.ImageListStreamer)(resources.GetObject("imgColors.ImageStream")));
      this.imgColors.Images.SetKeyName(0, "");
      this.imgColors.Images.SetKeyName(1, "");
      this.imgColors.Images.SetKeyName(2, "");
      this.imgColors.Images.SetKeyName(3, "");
      this.imgColors.Images.SetKeyName(4, "");
      // 
      // rbFillingColor
      // 
      this.rbFillingColor.FlatAppearance.BorderSize = 0;
      this.rbFillingColor.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbFillingColor.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbFillingColor.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.toolTip.SetToolTip(this.rbFillingColor, "Заливка цветом");
      // 
      // rbLookCascade
      // 
      this.rbLookCascade.FlatAppearance.BorderSize = 0;
      this.rbLookCascade.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbLookCascade.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbLookCascade.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.toolTip.SetToolTip(this.rbLookCascade, "Трехмерный вид");
      // 
      // rbMarkerBand1
      // 
      this.rbMarkerBand1.FlatAppearance.BorderSize = 0;
      this.rbMarkerBand1.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbMarkerBand1.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbMarkerBand1.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.toolTip.SetToolTip(this.rbMarkerBand1, "Полоса 1");
      // 
      // rbMarkerRow
      // 
      this.rbMarkerRow.FlatAppearance.BorderSize = 0;
      this.rbMarkerRow.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbMarkerRow.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbMarkerRow.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.toolTip.SetToolTip(this.rbMarkerRow, "Ряды");
      // 
      // rbMarkerBand2
      // 
      this.rbMarkerBand2.FlatAppearance.BorderSize = 0;
      this.rbMarkerBand2.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbMarkerBand2.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbMarkerBand2.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.toolTip.SetToolTip(this.rbMarkerBand2, "Полоса 2");
      // 
      // panelMarkerPoints
      // 
      this.panelMarkerPoints.Location = new System.Drawing.Point(797, 417);
      // 
      // biSpectrumAnalyzer
      // 
      this.biSpectrumAnalyzer.Bands.TemplateIndex = -1;
      this.biSpectrumAnalyzer.Bands.Templates = ((Dew.Signal.TStringStreamList)(resources.GetObject("resource.Templates")));
      this.biSpectrumAnalyzer.BiAnalyzer.Lines = ((Dew.Math.TVec)(resources.GetObject("resource.Lines")));
      this.biSpectrumAnalyzer.BiAnalyzer.Recursive = false;
      this.biSpectrumAnalyzer.BlockAssign = false;
      this.biSpectrumAnalyzer.Input = this.signalRead;
      this.biSpectrumAnalyzer.Name = "";
      this.biSpectrumAnalyzer.Peaks.Interpolation.Method = Dew.Signal.TInterpolationMethod.imNone;
      this.biSpectrumAnalyzer.Report.AmplitudeFormat = null;
      this.biSpectrumAnalyzer.Report.FrequencyFormat = null;
      this.biSpectrumAnalyzer.Report.PhaseFormat = null;
      this.biSpectrumAnalyzer.Stats.Averaging = Dew.Signal.TAveraging.avLinearInf;
      this.biSpectrumAnalyzer.Window = Dew.Signal.TSignalWindowType.wtHanning;
      // 
      // signalRead
      // 
      this.signalRead.BandWidthL = 0D;
      this.signalRead.BlockAssign = false;
      this.signalRead.FramesPerSecond = 0.0066666666666666671D;
      this.signalRead.Input = null;
      this.signalRead.Length = 150;
      this.signalRead.Name = "";
      this.signalRead.RecordPosition = ((long)(0));
      this.signalRead.SamplingFrequency = 4666.66666666667D;
      // 
      // labelMaxLength
      // 
      labelMaxLength.AutoSize = true;
      labelMaxLength.Location = new System.Drawing.Point(3, 4);
      labelMaxLength.Name = "labelMaxLength";
      labelMaxLength.Size = new System.Drawing.Size(88, 13);
      labelMaxLength.TabIndex = 9;
      labelMaxLength.Text = "Макс. отсчетов:";
      // 
      // panelCustomize
      // 
      this.panelCustomize.BackColor = System.Drawing.SystemColors.InactiveCaption;
      this.panelCustomize.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelCustomize.Controls.Add(this.btOptions);
      this.panelCustomize.Controls.Add(this.numMaxLength);
      this.panelCustomize.Controls.Add(labelMaxLength);
      this.panelCustomize.Controls.Add(this.btOrtogonal);
      this.panelCustomize.Controls.Add(this.chbShowBorders);
      this.panelCustomize.Location = new System.Drawing.Point(0, 58);
      this.panelCustomize.Name = "panelCustomize";
      this.panelCustomize.Size = new System.Drawing.Size(133, 119);
      this.panelCustomize.TabIndex = 10;
      this.panelCustomize.Visible = false;
      // 
      // btOptions
      // 
      this.btOptions.Location = new System.Drawing.Point(3, 91);
      this.btOptions.Name = "btOptions";
      this.btOptions.Size = new System.Drawing.Size(124, 23);
      this.btOptions.TabIndex = 12;
      this.btOptions.Text = "Настройка";
      this.btOptions.UseVisualStyleBackColor = true;
      this.btOptions.Click += new System.EventHandler(this.btOptions_Click);
      // 
      // numMaxLength
      // 
      this.numMaxLength.Location = new System.Drawing.Point(63, 20);
      this.numMaxLength.Maximum = new decimal(new int[] {
            1024,
            0,
            0,
            0});
      this.numMaxLength.Minimum = new decimal(new int[] {
            10,
            0,
            0,
            0});
      this.numMaxLength.Name = "numMaxLength";
      this.numMaxLength.Size = new System.Drawing.Size(64, 20);
      this.numMaxLength.TabIndex = 8;
      this.numMaxLength.Value = new decimal(new int[] {
            150,
            0,
            0,
            0});
      this.numMaxLength.ValueChanged += new System.EventHandler(this.numMaxLength_ValueChanged);
      // 
      // btOrtogonal
      // 
      this.btOrtogonal.Location = new System.Drawing.Point(3, 67);
      this.btOrtogonal.Name = "btOrtogonal";
      this.btOrtogonal.Size = new System.Drawing.Size(124, 23);
      this.btOrtogonal.TabIndex = 11;
      this.btOrtogonal.Text = "Ортогональный";
      this.btOrtogonal.UseVisualStyleBackColor = true;
      this.btOrtogonal.Click += new System.EventHandler(this.btOrtogonal_Click);
      // 
      // chbShowBorders
      // 
      this.chbShowBorders.AutoSize = true;
      this.chbShowBorders.Location = new System.Drawing.Point(6, 46);
      this.chbShowBorders.Name = "chbShowBorders";
      this.chbShowBorders.Size = new System.Drawing.Size(121, 17);
      this.chbShowBorders.TabIndex = 10;
      this.chbShowBorders.Text = "Показать границы";
      this.chbShowBorders.UseVisualStyleBackColor = true;
      this.chbShowBorders.CheckedChanged += new System.EventHandler(this.chbShowBorders_CheckedChanged);
      // 
      // editorChartSettings
      // 
      this.editorChartSettings.Chart = this.chart;
      this.editorChartSettings.HighLightTabs = false;
      this.editorChartSettings.Location = new System.Drawing.Point(0, 0);
      this.editorChartSettings.Name = "ChartEditor";
      this.editorChartSettings.Options = null;
      this.editorChartSettings.TabIndex = 0;
      // 
      // BicoherenceForm
      // 
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.ClientSize = new System.Drawing.Size(767, 362);
      this.Icon = ((System.Drawing.Icon)(resources.GetObject("$this.Icon")));
      this.Name = "BicoherenceForm";
      this.StartPosition = System.Windows.Forms.FormStartPosition.CenterScreen;
      this.Text = "Биспектры";
      this.panelMain.ResumeLayout(false);
      this.panelMain.PerformLayout();
      this.panelAcsSeriesList.ResumeLayout(false);
      this.panelMarkerPoints.ResumeLayout(false);
      this.panelCustomize.ResumeLayout(false);
      this.panelCustomize.PerformLayout();
      ((System.ComponentModel.ISupportInitialize)(this.numMaxLength)).EndInit();
      this.ResumeLayout(false);

        }

        #endregion

        private Dew.Signal.TBiSpectrumAnalyzer biSpectrumAnalyzer;
        private Dew.Signal.TSignalRead signalRead;
        private System.Windows.Forms.Panel panelCustomize;
        private Steema.TeeChart.Tools.Rotate toolRotate;
        private Steema.TeeChart.Editor editorChartSettings;
        private System.Windows.Forms.Button btOptions;
        private System.Windows.Forms.NumericUpDown numMaxLength;
        private System.Windows.Forms.Button btOrtogonal;
        private System.Windows.Forms.CheckBox chbShowBorders;
    }
}