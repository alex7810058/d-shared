namespace DSP.Processors.Ordinary
{
  partial class OrdSpectrDlg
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
      System.Windows.Forms.GroupBox gbAllows;
      System.Windows.Forms.Label labelFilterOrder;
      System.Windows.Forms.GroupBox gbSettings;
      System.Windows.Forms.Label labelUpperFreq;
      System.Windows.Forms.Label labelNumAverages;
      System.Windows.Forms.Label labelLength;
      this.chbCenter = new System.Windows.Forms.CheckBox();
      this.chbDecimate = new System.Windows.Forms.CheckBox();
      this.chbHannWindow = new System.Windows.Forms.CheckBox();
      this.chbLowFilter = new System.Windows.Forms.CheckBox();
      this.numOrder = new System.Windows.Forms.NumericUpDown();
      this.chbZeroFill = new System.Windows.Forms.CheckBox();
      this.numNumAverages = new System.Windows.Forms.NumericUpDown();
      this.numLength = new System.Windows.Forms.NumericUpDown();
      this.numFreq = new System.Windows.Forms.NumericUpDown();
      this.cbFreq = new System.Windows.Forms.ComboBox();
      this.cbLength = new System.Windows.Forms.ComboBox();
      this.cbNumAverages = new System.Windows.Forms.ComboBox();
      this.btCancel = new System.Windows.Forms.Button();
      this.btOK = new System.Windows.Forms.Button();
      gbAllows = new System.Windows.Forms.GroupBox();
      labelFilterOrder = new System.Windows.Forms.Label();
      gbSettings = new System.Windows.Forms.GroupBox();
      labelUpperFreq = new System.Windows.Forms.Label();
      labelNumAverages = new System.Windows.Forms.Label();
      labelLength = new System.Windows.Forms.Label();
      gbAllows.SuspendLayout();
      ((System.ComponentModel.ISupportInitialize)(this.numOrder)).BeginInit();
      gbSettings.SuspendLayout();
      ((System.ComponentModel.ISupportInitialize)(this.numNumAverages)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numLength)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numFreq)).BeginInit();
      this.SuspendLayout();
      // 
      // gbAllows
      // 
      gbAllows.Controls.Add(this.chbCenter);
      gbAllows.Controls.Add(labelFilterOrder);
      gbAllows.Controls.Add(this.chbDecimate);
      gbAllows.Controls.Add(this.chbHannWindow);
      gbAllows.Controls.Add(this.chbLowFilter);
      gbAllows.Controls.Add(this.numOrder);
      gbAllows.Controls.Add(this.chbZeroFill);
      gbAllows.Location = new System.Drawing.Point(6, 3);
      gbAllows.Name = "gbAllows";
      gbAllows.Size = new System.Drawing.Size(250, 157);
      gbAllows.TabIndex = 0;
      gbAllows.TabStop = false;
      gbAllows.Text = "Общие";
      // 
      // chbCenter
      // 
      this.chbCenter.AutoSize = true;
      this.chbCenter.Location = new System.Drawing.Point(6, 18);
      this.chbCenter.Name = "chbCenter";
      this.chbCenter.Size = new System.Drawing.Size(163, 17);
      this.chbCenter.TabIndex = 0;
      this.chbCenter.Text = "Применять центрирование";
      this.chbCenter.UseVisualStyleBackColor = true;
      // 
      // labelFilterOrder
      // 
      labelFilterOrder.AutoSize = true;
      labelFilterOrder.Location = new System.Drawing.Point(39, 61);
      labelFilterOrder.Name = "labelFilterOrder";
      labelFilterOrder.Size = new System.Drawing.Size(100, 13);
      labelFilterOrder.TabIndex = 2;
      labelFilterOrder.Text = "Порядок фильтра:";
      // 
      // chbDecimate
      // 
      this.chbDecimate.AutoSize = true;
      this.chbDecimate.Location = new System.Drawing.Point(6, 85);
      this.chbDecimate.Name = "chbDecimate";
      this.chbDecimate.Size = new System.Drawing.Size(144, 17);
      this.chbDecimate.TabIndex = 4;
      this.chbDecimate.Text = "Применять децимацию";
      this.chbDecimate.UseVisualStyleBackColor = true;
      // 
      // chbHannWindow
      // 
      this.chbHannWindow.AutoSize = true;
      this.chbHannWindow.Location = new System.Drawing.Point(6, 131);
      this.chbHannWindow.Name = "chbHannWindow";
      this.chbHannWindow.Size = new System.Drawing.Size(146, 17);
      this.chbHannWindow.TabIndex = 6;
      this.chbHannWindow.Text = "Применять Окно Ханна";
      this.chbHannWindow.UseVisualStyleBackColor = true;
      // 
      // chbLowFilter
      // 
      this.chbLowFilter.AutoSize = true;
      this.chbLowFilter.Location = new System.Drawing.Point(6, 41);
      this.chbLowFilter.Name = "chbLowFilter";
      this.chbLowFilter.Size = new System.Drawing.Size(199, 17);
      this.chbLowFilter.TabIndex = 1;
      this.chbLowFilter.Text = "Применять фильтр нижних частот";
      this.chbLowFilter.UseVisualStyleBackColor = true;
      // 
      // numOrder
      // 
      this.numOrder.Location = new System.Drawing.Point(143, 59);
      this.numOrder.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numOrder.Name = "numOrder";
      this.numOrder.Size = new System.Drawing.Size(66, 20);
      this.numOrder.TabIndex = 3;
      this.numOrder.Value = new decimal(new int[] {
            6,
            0,
            0,
            0});
      // 
      // chbZeroFill
      // 
      this.chbZeroFill.AutoSize = true;
      this.chbZeroFill.Location = new System.Drawing.Point(6, 108);
      this.chbZeroFill.Name = "chbZeroFill";
      this.chbZeroFill.Size = new System.Drawing.Size(198, 17);
      this.chbZeroFill.TabIndex = 5;
      this.chbZeroFill.Text = "Применять дозаполнение нулями";
      this.chbZeroFill.UseVisualStyleBackColor = true;
      // 
      // gbSettings
      // 
      gbSettings.Controls.Add(this.numNumAverages);
      gbSettings.Controls.Add(this.numLength);
      gbSettings.Controls.Add(this.numFreq);
      gbSettings.Controls.Add(labelUpperFreq);
      gbSettings.Controls.Add(labelNumAverages);
      gbSettings.Controls.Add(labelLength);
      gbSettings.Controls.Add(this.cbFreq);
      gbSettings.Controls.Add(this.cbLength);
      gbSettings.Controls.Add(this.cbNumAverages);
      gbSettings.Location = new System.Drawing.Point(6, 164);
      gbSettings.Name = "gbSettings";
      gbSettings.Size = new System.Drawing.Size(250, 96);
      gbSettings.TabIndex = 1;
      gbSettings.TabStop = false;
      gbSettings.Text = "Настройки спектра";
      // 
      // numNumAverages
      // 
      this.numNumAverages.Location = new System.Drawing.Point(124, 70);
      this.numNumAverages.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numNumAverages.Name = "numNumAverages";
      this.numNumAverages.Size = new System.Drawing.Size(66, 20);
      this.numNumAverages.TabIndex = 7;
      this.numNumAverages.Value = new decimal(new int[] {
            1,
            0,
            0,
            0});
      // 
      // numLength
      // 
      this.numLength.Increment = new decimal(new int[] {
            100,
            0,
            0,
            0});
      this.numLength.Location = new System.Drawing.Point(124, 45);
      this.numLength.Maximum = new decimal(new int[] {
            100000000,
            0,
            0,
            0});
      this.numLength.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numLength.Name = "numLength";
      this.numLength.Size = new System.Drawing.Size(66, 20);
      this.numLength.TabIndex = 4;
      this.numLength.Value = new decimal(new int[] {
            1,
            0,
            0,
            0});
      // 
      // numFreq
      // 
      this.numFreq.Increment = new decimal(new int[] {
            500,
            0,
            0,
            0});
      this.numFreq.Location = new System.Drawing.Point(124, 20);
      this.numFreq.Maximum = new decimal(new int[] {
            100000000,
            0,
            0,
            0});
      this.numFreq.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numFreq.Name = "numFreq";
      this.numFreq.Size = new System.Drawing.Size(66, 20);
      this.numFreq.TabIndex = 1;
      this.numFreq.Value = new decimal(new int[] {
            1,
            0,
            0,
            0});
      // 
      // labelUpperFreq
      // 
      labelUpperFreq.AutoSize = true;
      labelUpperFreq.Location = new System.Drawing.Point(12, 22);
      labelUpperFreq.Name = "labelUpperFreq";
      labelUpperFreq.Size = new System.Drawing.Size(97, 13);
      labelUpperFreq.TabIndex = 0;
      labelUpperFreq.Text = "Макс. частота, Гц";
      // 
      // labelNumAverages
      // 
      labelNumAverages.AutoSize = true;
      labelNumAverages.Location = new System.Drawing.Point(40, 72);
      labelNumAverages.Name = "labelNumAverages";
      labelNumAverages.Size = new System.Drawing.Size(69, 13);
      labelNumAverages.TabIndex = 6;
      labelNumAverages.Text = "Усреднений";
      // 
      // labelLength
      // 
      labelLength.AutoSize = true;
      labelLength.Location = new System.Drawing.Point(25, 47);
      labelLength.Name = "labelLength";
      labelLength.Size = new System.Drawing.Size(84, 13);
      labelLength.TabIndex = 3;
      labelLength.Text = "Длина спектра";
      // 
      // cbFreq
      // 
      this.cbFreq.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
      this.cbFreq.DropDownWidth = 70;
      this.cbFreq.FormatString = "N0";
      this.cbFreq.FormattingEnabled = true;
      this.cbFreq.Location = new System.Drawing.Point(192, 19);
      this.cbFreq.Name = "cbFreq";
      this.cbFreq.Size = new System.Drawing.Size(17, 21);
      this.cbFreq.TabIndex = 2;
      // 
      // cbLength
      // 
      this.cbLength.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
      this.cbLength.DropDownWidth = 70;
      this.cbLength.FormatString = "N0";
      this.cbLength.FormattingEnabled = true;
      this.cbLength.Location = new System.Drawing.Point(192, 44);
      this.cbLength.Name = "cbLength";
      this.cbLength.Size = new System.Drawing.Size(17, 21);
      this.cbLength.TabIndex = 5;
      // 
      // cbNumAverages
      // 
      this.cbNumAverages.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
      this.cbNumAverages.DropDownWidth = 70;
      this.cbNumAverages.FormatString = "N0";
      this.cbNumAverages.FormattingEnabled = true;
      this.cbNumAverages.Location = new System.Drawing.Point(192, 69);
      this.cbNumAverages.Name = "cbNumAverages";
      this.cbNumAverages.Size = new System.Drawing.Size(17, 21);
      this.cbNumAverages.TabIndex = 8;
      // 
      // btCancel
      // 
      this.btCancel.DialogResult = System.Windows.Forms.DialogResult.Cancel;
      this.btCancel.Location = new System.Drawing.Point(67, 266);
      this.btCancel.Name = "btCancel";
      this.btCancel.Size = new System.Drawing.Size(80, 26);
      this.btCancel.TabIndex = 3;
      this.btCancel.Text = "Отмена";
      this.btCancel.UseVisualStyleBackColor = true;
      // 
      // btOK
      // 
      this.btOK.DialogResult = System.Windows.Forms.DialogResult.OK;
      this.btOK.Location = new System.Drawing.Point(167, 266);
      this.btOK.Name = "btOK";
      this.btOK.Size = new System.Drawing.Size(80, 26);
      this.btOK.TabIndex = 2;
      this.btOK.Text = "OK";
      this.btOK.UseVisualStyleBackColor = true;
      // 
      // OrdSpectrDlg
      // 
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.BackColor = System.Drawing.SystemColors.Info;
      this.CancelButton = this.btCancel;
      this.ClientSize = new System.Drawing.Size(264, 304);
      this.Controls.Add(gbSettings);
      this.Controls.Add(gbAllows);
      this.Controls.Add(this.btCancel);
      this.Controls.Add(this.btOK);
      this.FormBorderStyle = System.Windows.Forms.FormBorderStyle.FixedToolWindow;
      this.KeyPreview = true;
      this.MaximizeBox = false;
      this.Name = "OrdSpectrDlg";
      this.StartPosition = System.Windows.Forms.FormStartPosition.CenterParent;
      this.Text = "Расчет спектра";
      this.Load += new System.EventHandler(this.OrdSpectrDlg_Load);
      gbAllows.ResumeLayout(false);
      gbAllows.PerformLayout();
      ((System.ComponentModel.ISupportInitialize)(this.numOrder)).EndInit();
      gbSettings.ResumeLayout(false);
      gbSettings.PerformLayout();
      ((System.ComponentModel.ISupportInitialize)(this.numNumAverages)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numLength)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numFreq)).EndInit();
      this.ResumeLayout(false);

    }

    #endregion

    private System.Windows.Forms.Button btCancel;
    private System.Windows.Forms.CheckBox chbZeroFill;
    private System.Windows.Forms.Button btOK;
    private System.Windows.Forms.CheckBox chbHannWindow;
    private System.Windows.Forms.CheckBox chbLowFilter;
    private System.Windows.Forms.NumericUpDown numOrder;
    private System.Windows.Forms.CheckBox chbDecimate;
    private System.Windows.Forms.ComboBox cbFreq;
    private System.Windows.Forms.ComboBox cbLength;
    private System.Windows.Forms.ComboBox cbNumAverages;
    private System.Windows.Forms.NumericUpDown numNumAverages;
    private System.Windows.Forms.NumericUpDown numLength;
    private System.Windows.Forms.NumericUpDown numFreq;
    private System.Windows.Forms.CheckBox chbCenter;

  }
}